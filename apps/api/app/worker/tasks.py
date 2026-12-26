# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""
Celery tasks — all background jobs for MoniMata.

Transactions are created by the bank-alert webhook or manual entry; there is
no polling of external APIs.  Tasks here handle work that should be offloaded
from the request path or needs a scheduled trigger.

  categorize_transactions          — enqueued by bank-alert webhook after upsert
  generate_recurring_transactions  — beat: daily, 00:05 WAT
  deliver_queued_nudges            — beat: every 10 minutes
  nudge_to_review                  — beat: every 15 minutes
  settle_streaks                   — beat: every 15 minutes
  file_with_ai                     — what's left for the user's own AI key
  withdraw_pushes                  — enqueued when a member acts on a transaction
"""

from __future__ import annotations

import logging
from typing import TYPE_CHECKING, cast

import app.worker.beat_schedule as _beat_schedule  # noqa: F401 — registers beat schedule
from app.core.database import SessionLocal
from app.worker.celery_app import CeleryTask, celery_app

if TYPE_CHECKING:
    from sqlalchemy.orm import Session

    from app.models.transaction import Transaction

logger = logging.getLogger(__name__)


# ── categorize_transactions ───────────────────────────────────────────────────


def _tell(db: Session, txs: list[Transaction], push: bool, asked_by: str | None) -> None:
    """Push these to whoever gave them to MoniMata, or to every member."""
    from app.services.transaction_push import tell, tell_members

    if asked_by is not None:
        tell(db, asked_by, txs, asked=True)
    elif push:
        tell_members(db, txs)


@celery_app.task(name="app.worker.tasks.categorize_transactions", bind=True)
def categorize_transactions(
    self, transaction_ids: list[str], push: bool = False, asked_by: str | None = None
) -> None:
    """Run the categorization pipeline for a list of transaction IDs.

    Triggered by the bank-alert webhook after new transactions are inserted.
    ``push`` tells every member of the plan about each once it's filed; what's
    left for someone's AI key is told after that. ``asked_by`` is the user who
    gave MoniMata these transactions themselves: only they're told.
    """
    from app.models.transaction import Transaction
    from app.services.ai_filing import usable_key
    from app.services.categorization import Filed, file_transactions
    from app.services.nudge_engine import evaluate_transaction_nudges
    from app.services.transfers import pair_history
    from app.ws_manager import notify_plan

    db = SessionLocal()
    try:
        txs = db.query(Transaction).filter(Transaction.id.in_(transaction_ids)).all()
        plan_ids = {str(tx.plan_id) for tx in txs}
        try:
            for pid in {str(tx.plan_id) for tx in txs if not tx.counts}:
                pair_history(db, pid)
            done = file_transactions(db, txs)
            db.commit()
        except Exception:
            # They're in the Plan all the same, waiting in Review.
            db.rollback()
            logger.exception("categorize_transactions: filing failed")
            done = {}
        # (user whose AI key to use, plan) → money out nothing here could place
        unresolved: dict[tuple[str, str], list[str]] = {}
        for tx in txs:
            if done.get(str(tx.id)) is Filed.unknown and tx.created_by:
                key = (str(tx.created_by), str(tx.plan_id))
                unresolved.setdefault(key, []).append(str(tx.id))
        for_ai = {
            tx_id for (uid, _), ids in unresolved.items() if usable_key(db, uid) for tx_id in ids
        }
        _tell(db, [tx for tx in txs if str(tx.id) not in for_ai], push, asked_by)
        for tx in txs:
            if done.get(str(tx.id)) is Filed.filed and tx.type == "debit":
                evaluate_transaction_nudges(db, tx)
        db.commit()

        for (uid, pid), ids in unresolved.items():
            if for_ai.issuperset(ids):
                cast(CeleryTask, file_with_ai).delay(uid, pid, ids, push=push, asked_by=asked_by)

        for pid in plan_ids:
            notify_plan(db, pid, ["transactions", "budget", "nudges"])
    except Exception:
        db.rollback()
        logger.exception("categorize_transactions failed")
        raise
    finally:
        db.close()


# ── generate_recurring_transactions ──────────────────────────────────────────


@celery_app.task(name="app.worker.tasks.generate_recurring_transactions")
def generate_recurring_transactions() -> None:
    """Beat: create the transactions every recurring rule has due today."""
    from app.services.recurring import generate_due_transactions

    db = SessionLocal()
    try:
        created = generate_due_transactions(db)
        logger.info("generate_recurring_transactions: created=%d", created)
    finally:
        db.close()


@celery_app.task(name="app.worker.tasks.check_bank_alerts")
def check_bank_alerts() -> None:
    """Beat: tell users about accounts gone quiet, and forget alerts held for
    30 days, old pushes, and what can no longer be undone in Review."""
    from app.services import review_undo, transaction_push
    from app.services.held_alerts import purge, tell_quiet_accounts

    db = SessionLocal()
    try:
        quiet = tell_quiet_accounts(db)
        gone = purge(db)
        review_undo.purge(db)
        transaction_push.purge(db)
        logger.info("check_bank_alerts: quiet=%d purged=%d", quiet, gone)
    finally:
        db.close()


@celery_app.task(name="app.worker.tasks.tell_lapsed_plans")
def tell_lapsed_plans() -> None:
    """Beat: tell the people in a plan that its owner's subscription has ended."""
    from app.services.together import tell_lapsed

    db = SessionLocal()
    try:
        logger.info("tell_lapsed_plans: told=%d", tell_lapsed(db))
    finally:
        db.close()


# ── deliver_queued_nudges ─────────────────────────────────────────────────────


@celery_app.task(name="app.worker.tasks.deliver_queued_nudges")
def deliver_queued_nudges() -> None:
    """Push the nudges, updates and transactions kept during each user's quiet
    hours, once those hours are over on the user's clock."""
    from app.services.nudge_engine import deliver_queued
    from app.services.transaction_push import deliver_waiting
    from app.ws_manager import notify_user

    db = SessionLocal()
    try:
        users = deliver_queued(db)
        logger.info("deliver_queued_nudges: delivered to %d users", len(users))
        for uid in users:
            notify_user(uid, ["nudges"])
        deliver_waiting(db)
    finally:
        db.close()


@celery_app.task(name="app.worker.tasks.withdraw_pushes")
def withdraw_pushes(transaction_ids: list[str]) -> None:
    """Take the pushes about these off every member's phones: one of them has
    acted on them."""
    from app.services.transaction_push import withdraw_sent

    db = SessionLocal()
    try:
        withdraw_sent(db, transaction_ids)
    finally:
        db.close()


@celery_app.task(name="app.worker.tasks.nudge_to_review")
def nudge_to_review() -> None:
    """Beat: the evening nudge, for users with transactions to review."""
    from app.services import review_nudge
    from app.ws_manager import notify_user

    db = SessionLocal()
    try:
        users = review_nudge.nudge_to_review(db)
        logger.info("nudge_to_review: nudged %d users", len(users))
        for uid in users:
            notify_user(uid, ["nudges"])
    finally:
        db.close()


@celery_app.task(name="app.worker.tasks.settle_streaks")
def settle_streaks() -> None:
    """Beat: what yesterday did for each running Streak, once it's over."""
    from app.services import streak

    db = SessionLocal()
    try:
        logger.info("settle_streaks: settled %d users", streak.close_all(db))
    finally:
        db.close()


# ── file_with_ai ─────────────────────────────────────────────────────────────


@celery_app.task(name="app.worker.tasks.file_with_ai", bind=True, max_retries=3)
def file_with_ai(
    self,
    user_id: str,
    plan_id: str,
    tx_ids: list[str] | None = None,
    push: bool = False,
    asked_by: str | None = None,
) -> None:
    """Ask the user's own AI about these transactions, or all of theirs that
    wait in the plan (``app.services.ai_filing``).

    ``push`` and ``asked_by`` say who's told, as for ``categorize_transactions``.
    They're told after the first try, whatever came of it: news doesn't wait for
    a provider to recover.
    """
    from app.models.transaction import Transaction
    from app.services import ai_filing
    from app.services.nudge_engine import evaluate_filed
    from app.ws_manager import notify_plan, notify_user

    db = SessionLocal()
    done = ai_filing.Outcome()
    try:
        try:
            done = ai_filing.file_with_ai(db, user_id, plan_id, tx_ids)
        except Exception:
            db.rollback()
            logger.exception("file_with_ai failed for user=%s", user_id)
        if tx_ids:
            txs = db.query(Transaction).filter(Transaction.id.in_(tx_ids)).all()
            _tell(db, txs, push, asked_by)
        if done.filed:
            evaluate_filed(db, done.filed)
            db.commit()
            notify_plan(db, plan_id, ["transactions", "budget", "nudges"])
        if done.filed or done.recovered:
            notify_user(user_id, ["ai"])
        if done.recovered:
            ai_filing.file_waiting(db, user_id)
    finally:
        db.close()
    if done.again and self.request.retries < self.max_retries:
        raise self.retry(
            args=(user_id, plan_id, done.again),
            kwargs={},
            countdown=60 * 5**self.request.retries,
        )


# ── embed_category_rule ───────────────────────────────────────────────────────


@celery_app.task(
    name="app.worker.tasks.embed_category_rule",
    bind=True,
    max_retries=3,
    default_retry_delay=30,
    queue="embeddings",
)
def embed_category_rule(self, rule_id: str) -> None:  # type: ignore[misc]
    """Generate and store a 384-dim embedding for a UserCategoryRule.

    Routed to the 'embeddings' queue whose worker must be started with
    --concurrency=1 to prevent concurrent PyTorch matrix operations.

    Enqueued when a UserCategoryRule is created (``refresh_rules``).
    """
    from app.models.user_category_rule import UserCategoryRule
    from app.services.categorization.embeddings import encode

    db = SessionLocal()
    try:
        rule = db.get(UserCategoryRule, rule_id)
        if rule is None:
            logger.warning("embed_category_rule: rule %s not found — skipping", rule_id)
            return
        rule.embedding = encode(rule.merchant)
        db.commit()
        logger.info("embed_category_rule: embedded rule %s", rule_id)
    except Exception as exc:
        db.rollback()
        logger.exception("embed_category_rule failed for rule=%s", rule_id)
        raise self.retry(exc=exc)
    finally:
        db.close()


# ── read_shared_file ──────────────────────────────────────────────────────────


@celery_app.task(name="app.worker.tasks.read_shared_file", bind=True)
def read_shared_file(self, content_b64: str, user_id: str) -> None:
    """Bring in a file shared from another app, or tell the user why not."""
    import base64 as _base64

    from app.models.user import User
    from app.services import shared_files
    from app.services.nudge_engine import send_shared_file_failed_push

    db = SessionLocal()
    try:
        user = db.get(User, user_id)
        if user is None:
            logger.warning("read_shared_file: user gone user=%s", user_id)
            return
        try:
            shared_files.read(db, user, _base64.b64decode(content_b64))
        except Exception:
            logger.exception("read_shared_file: failed user=%s", user_id)
            db.rollback()
            send_shared_file_failed_push(db, user, "unreadable")
    finally:
        db.close()


# ── process_bank_statement ────────────────────────────────────────────────────


@celery_app.task(name="app.worker.tasks.process_bank_statement", bind=True)
def process_bank_statement(
    self,
    pdf_b64: str,
    filename: str,
    bank_slug: str,
    account_id: str,
    user_id: str,
    password: str = "",
    asked: bool = False,
) -> None:
    """Read a bank statement into its account, then tell the user how it went."""
    import base64 as _base64

    from app.models.bank_account import BankAccount
    from app.models.user import User
    from app.services.ingestion import parse_statement
    from app.services.ingestion.registry import get_bank
    from app.services.nudge_engine import send_statement_failed_push, send_statement_processed_push
    from app.services.statements import import_statement
    from app.ws_manager import notify_plan

    db = SessionLocal()
    try:
        user = db.get(User, user_id)
        account = db.get(BankAccount, account_id)
        if account is None or user is None:
            logger.warning(
                "process_bank_statement: account or user gone account=%s user=%s",
                account_id,
                user_id,
            )
            return
        bank = get_bank(bank_slug)
        bank_name = bank.display_name if bank else bank_slug

        result = None
        try:
            statement = parse_statement(_base64.b64decode(pdf_b64), filename, bank_slug, password)
            result = import_statement(db, account, statement, user_id)
        except Exception:
            logger.exception(
                "process_bank_statement: failed bank=%s account=%s", bank_slug, account_id
            )
            db.rollback()

        # The Update comes first: the app looks for it once the reading is over.
        try:
            if result is None:
                send_statement_failed_push(
                    db,
                    user,
                    bank_name,
                    plan_id=str(account.plan_id),
                    account_id=account_id,
                    asked=asked,
                )
            else:
                send_statement_processed_push(
                    db,
                    user,
                    bank_name,
                    result,
                    plan_id=str(account.plan_id),
                    account_id=account_id,
                    asked=asked,
                )
        except Exception:
            logger.exception("process_bank_statement: update not made account=%s", account_id)
            db.rollback()
        account.statement_reading_at = None
        db.commit()

        if result is None:
            notify_plan(db, account.plan_id, ["accounts", "nudges"])
            return

        logger.info(
            "process_bank_statement: bank=%s account=%s added=%d matched=%d history=%d",
            bank_slug,
            account_id,
            result.added,
            result.matched,
            result.history,
        )
        if result.new_ids:
            try:
                cast(CeleryTask, categorize_transactions).delay(result.new_ids)
            except Exception:
                logger.exception(
                    "process_bank_statement: failed to enqueue categorize_transactions"
                )
        notify_plan(db, account.plan_id, ["transactions", "budget", "accounts", "nudges"])
    finally:
        db.close()


# ── roll_up_nudge_stats ──────────────────────────────────────────────────────


@celery_app.task(name="app.worker.tasks.roll_up_nudge_stats")
def roll_up_nudge_stats() -> None:
    """Roll up previous WAT day's nudge metrics into nudge_stats."""
    from app.services.nudge_metrics import roll_up_nudge_stats as _rollup

    db = SessionLocal()
    try:
        _rollup(db)
    except Exception:
        db.rollback()
        logger.exception("roll_up_nudge_stats failed")
        raise
    finally:
        db.close()
