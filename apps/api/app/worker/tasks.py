# MoniMata - zero-based budgeting for Nigerians
# Copyright (C) 2026  MoniMata Contributors
#
# This program is free software: you can redistribute it and/or modify
# it under the terms of the GNU Affero General Public License as published
# by the Free Software Foundation, either version 3 of the License, or
# (at your option) any later version.
#
# This program is distributed in the hope that it will be useful,
# but WITHOUT ANY WARRANTY; without even the implied warranty of
# MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
# GNU Affero General Public License for more details.
#
# You should have received a copy of the GNU Affero General Public License
# along with this program.  If not, see <https://www.gnu.org/licenses/>.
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
"""

from __future__ import annotations

import logging
from datetime import UTC, datetime
from typing import TYPE_CHECKING, cast

import app.worker.beat_schedule as _beat_schedule  # noqa: F401 — registers beat schedule
from app.core.database import SessionLocal
from app.worker.celery_app import CeleryTask, celery_app

if TYPE_CHECKING:
    from sqlalchemy.orm import Session

    from app.models.user_ai_credential import UserAiCredential

logger = logging.getLogger(__name__)


def _ai_key(db: Session, user_id: str) -> UserAiCredential | None:
    """The user's own AI key, when they have one that works: the latest."""
    from app.models.user_ai_credential import UserAiCredential

    return (
        db.query(UserAiCredential)
        .filter(UserAiCredential.user_id == user_id, UserAiCredential.is_active.is_(True))
        .order_by(UserAiCredential.created_at.desc())
        .first()
    )


# ── categorize_transactions ───────────────────────────────────────────────────


@celery_app.task(name="app.worker.tasks.categorize_transactions", bind=True)
def categorize_transactions(self, transaction_ids: list[str], push_to: str | None = None) -> None:
    """Run the categorization pipeline for a list of transaction IDs.

    Triggered by the bank-alert webhook after new transactions are inserted.
    ``push_to`` is the user to tell about each once it's filed; what's left for
    their AI key is told after that.
    """
    from app.models.transaction import Transaction
    from app.services.categorization import Filed, file_transactions
    from app.services.nudge_engine import evaluate_transaction_nudges
    from app.services.transaction_push import tell
    from app.ws_manager import notify_plan

    db = SessionLocal()
    try:
        txs = db.query(Transaction).filter(Transaction.id.in_(transaction_ids)).all()
        plan_ids = {str(tx.plan_id) for tx in txs}
        try:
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
            tx_id for (uid, _), ids in unresolved.items() if _ai_key(db, uid) for tx_id in ids
        }
        if push_to is not None:
            tell(db, push_to, [tx for tx in txs if str(tx.id) not in for_ai])
        for tx in txs:
            if done.get(str(tx.id)) is Filed.filed and tx.type == "debit":
                evaluate_transaction_nudges(db, tx)
        db.commit()

        # One LLM batch per (user, plan): categories are the plan's own.
        for (uid, pid), ids in unresolved.items():
            if for_ai.issuperset(ids):
                cast(CeleryTask, run_llm_categorization).delay(uid, pid, ids, push_to=push_to)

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
    30 days and what can no longer be undone in Review."""
    from app.services import review_undo
    from app.services.held_alerts import purge, tell_quiet_accounts

    db = SessionLocal()
    try:
        quiet = tell_quiet_accounts(db)
        gone = purge(db)
        review_undo.purge(db)
        logger.info("check_bank_alerts: quiet=%d purged=%d", quiet, gone)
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


# ── run_llm_categorization ───────────────────────────────────────────────────


@celery_app.task(
    name="app.worker.tasks.run_llm_categorization",
    bind=True,
    max_retries=3,
)
def run_llm_categorization(
    self,
    user_id: str,
    plan_id: str,
    tx_ids: list[str],
    notify_on_completion: bool = False,
    push_to: str | None = None,
) -> None:  # type: ignore[misc]
    """Batch-categorise one plan's transactions using a member's BYOK LLM credential.

    The transactions must belong to ``plan_id`` and the user must be a member
    of it; categories come from that plan.

    Called by categorize_transactions after Tiers 1-3 leave transactions
    uncategorised.  Errors are handled per-status:
      - 429 / 503 → exponential backoff retry
      - 401 / 402 → deactivate credential + send push nudge, no retry
      - Persistent failure → leave category_id=None, set category_confidence=0

    When ``notify_on_completion=True`` (manual trigger), a push nudge is sent
    on success with categorisation stats, and on final retry failure.

    ``push_to`` is the user to tell about each transaction. They're told after
    the first try, whatever came of it: news doesn't wait for a provider to
    recover.
    """
    from app.core.security import decrypt_api_key
    from app.models.category import Category
    from app.models.transaction import Transaction, needs_category
    from app.models.user_ai_usage_log import UserAiUsageLog
    from app.services.llm import LlmHttpError, call_llm
    from app.services.nudge_engine import create_nudge
    from app.services.plans import member_plan_ids
    from app.services.update_copy import TITLES, say, voice_of

    db = SessionLocal()
    try:
        credential = _ai_key(db, user_id)
        if credential is None:
            logger.info("run_llm_categorization: no active credential for user=%s", user_id)
            return

        # Decrypt the API key in-memory — never log it.
        api_key = decrypt_api_key(credential.encrypted_api_key)

        # Load transactions that are still uncategorised.
        txs = (
            db.query(Transaction)
            .filter(
                Transaction.id.in_(tx_ids),
                Transaction.plan_id == plan_id,
                Transaction.plan_id.in_(member_plan_ids(user_id)),
                Transaction.type == "debit",
                needs_category(),
            )
            .all()
        )
        if not txs:
            return

        # Load the plan's visible categories.
        categories = (
            db.query(Category).filter(Category.plan_id == plan_id, ~Category.is_hidden).all()
        )
        category_names = [c.name for c in categories]
        category_by_name = {c.name.lower(): c for c in categories}

        tx_batch = [{"id": tx.id, "narration": tx.cleaned_narration or tx.narration} for tx in txs]

        try:
            results, prompt_tokens, completion_tokens = call_llm(
                provider=credential.provider,
                api_key=api_key,
                transactions=tx_batch,
                categories=category_names,
            )
        except LlmHttpError as exc:
            # Any 4xx except 429 is a permanent client error — do not retry.
            is_permanent = 400 <= exc.status_code < 500 and exc.status_code != 429
            if is_permanent:
                from app.models.user import User

                if exc.status_code in (401, 402, 403):
                    # Invalid / exhausted / forbidden key — deactivate.
                    credential.is_active = False
                    db.commit()
                    user_obj = db.get(User, user_id)
                    if user_obj:
                        create_nudge(
                            db=db,
                            user=user_obj,
                            trigger_type="ai_credential_invalid",
                            title=TITLES["ai_credential_invalid"],
                            message=say("ai_credential_invalid", voice_of(user_obj.nudge_settings)),
                            context={
                                "nudge_type": "ai_credential_invalid",
                                "screen": "settings",
                            },
                        )
                        db.commit()
                elif notify_on_completion:
                    # 400 / other 4xx — bad request (e.g. malformed key).
                    user_obj = db.get(User, user_id)
                    if user_obj:
                        create_nudge(
                            db=db,
                            user=user_obj,
                            trigger_type="llm_categorization_failed",
                            title=TITLES["llm_categorization_failed"],
                            message=say(
                                "llm_categorization_failed",
                                voice_of(user_obj.nudge_settings),
                                status=exc.status_code,
                            ),
                            context={
                                "nudge_type": "llm_categorization_failed",
                                "screen": "settings",
                            },
                            plan_id=plan_id,
                        )
                        db.commit()
                logger.warning(
                    "run_llm_categorization: permanent error HTTP %s user=%s",
                    exc.status_code,
                    user_id,
                )
                return
            # 429 / 5xx — transient; retry with exponential backoff.
            countdown = 30 * (2**self.request.retries)
            raise self.retry(exc=exc, countdown=countdown)

        finally:
            # Best-effort: overwrite the local variable before GC.
            api_key = ""  # noqa: F841

        # Apply results to transactions and log usage.
        tx_by_id = {tx.id: tx for tx in txs}
        success_count = 0
        for item in results:
            tx_id = item.get("tx_id")
            cat_name = item.get("category")
            confidence = int(item.get("confidence", 0))
            tx = tx_by_id.get(str(tx_id))
            if tx is None:
                continue

            matched_cat = category_by_name.get(cat_name.lower()) if cat_name else None
            if matched_cat and confidence > 0:
                tx.category_id = matched_cat.id
                tx.categorization_source = "llm"
                tx.category_confidence = min(confidence, 100)
                success_count += 1

            db.add(
                UserAiUsageLog(
                    user_id=user_id,
                    transaction_id=tx.id,
                    provider=credential.provider,
                    prompt_tokens=prompt_tokens,
                    completion_tokens=completion_tokens,
                )
            )

        db.commit()
        logger.info(
            "run_llm_categorization: processed %d transactions for user=%s",
            len(txs),
            user_id,
        )

        # Success nudge for manual triggers.
        if notify_on_completion:
            from app.models.user import User
            from app.ws_manager import notify_plan, notify_user

            user_obj = db.get(User, user_id)
            if user_obj:
                failed_count = len(txs) - success_count
                voice = voice_of(user_obj.nudge_settings)
                body = say(
                    "llm_categorization_complete",
                    voice,
                    success=success_count,
                    total=len(txs),
                    provider=credential.provider.title(),
                )
                if failed_count:
                    body += say("llm_categorization_unmatched", voice, failed=failed_count)
                create_nudge(
                    db=db,
                    user=user_obj,
                    trigger_type="llm_categorization_complete",
                    title=TITLES["llm_categorization_complete"],
                    message=body,
                    plan_id=plan_id,
                    context={
                        "nudge_type": "llm_categorization_complete",
                        "screen": "transactions",
                        "success_count": success_count,
                        "failed_count": failed_count,
                        "total": len(txs),
                        "provider": credential.provider,
                    },
                )
                db.commit()
                notify_user(user_id, ["nudges"])
                notify_plan(db, plan_id, ["transactions"])
    except Exception as exc:
        from celery.exceptions import Retry

        if isinstance(exc, Retry):
            # Already scheduled by the inner LlmHttpError handler — propagate
            # without double-processing or double-nudging.
            raise
        db.rollback()
        logger.exception("run_llm_categorization failed for user=%s", user_id)
        # On the final retry, send a failure nudge if manually triggered.
        if notify_on_completion and self.request.retries >= self.max_retries:
            try:
                from app.models.user import User
                from app.services.nudge_engine import create_nudge as _cn

                with SessionLocal() as nudge_db:
                    user_obj = nudge_db.get(User, user_id)
                    if user_obj:
                        _cn(
                            db=nudge_db,
                            user=user_obj,
                            trigger_type="llm_categorization_failed",
                            title=TITLES["llm_categorization_failed"],
                            message=say(
                                "llm_categorization_gave_up", voice_of(user_obj.nudge_settings)
                            ),
                            context={
                                "nudge_type": "llm_categorization_failed",
                                "screen": "transactions",
                            },
                            plan_id=plan_id,
                        )
                        nudge_db.commit()
            except Exception:
                logger.exception("run_llm_categorization: failed to send failure nudge")
        raise self.retry(exc=exc, countdown=60 * (2**self.request.retries))
    finally:
        if push_to is not None and self.request.retries == 0:
            from app.services.transaction_push import tell

            db.rollback()
            tell(db, push_to, db.query(Transaction).filter(Transaction.id.in_(tx_ids)).all())
        db.close()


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
        account.statement_reading_at = None
        db.commit()

        if result is None:
            send_statement_failed_push(
                db, user, bank_name, plan_id=str(account.plan_id), account_id=account_id
            )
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
        send_statement_processed_push(
            db, user, bank_name, result, plan_id=str(account.plan_id), account_id=account_id
        )
        notify_plan(db, account.plan_id, ["transactions", "budget", "accounts", "nudges"])
    finally:
        db.close()


# ── process_receipt ───────────────────────────────────────────────────────────


@celery_app.task(name="app.worker.tasks.process_receipt", bind=True)
def process_receipt(
    self,
    image_b64: str,
    user_id: str,
    plan_id: str,
) -> None:
    """Identify the bank and account from a receipt image, then upsert the transaction.

    Parameters
    ----------
    image_b64:
        Base64-encoded raw image bytes (JPEG / PNG / WebP).
    user_id:
        UUID string of the ``User`` who uploaded the receipt.
    plan_id:
        The plan it was uploaded in; only that plan's accounts are matched.

    Flow
    ----
    1. Decode bytes and call ``identify_receipt()`` — tries every registered
       parser's ``identify()`` until one recognises the image and returns
       ``(bank_slug, account_suffix)``.
    2. Decrypt all the user's accounts for that bank, find the one whose
       account number ends with the suffix.
    3. Call ``parse_receipt(image_bytes, bank_slug, account_number)`` for the
       full parse.
    4. Dedup by ``external_ref``, upsert, categorize, notify.
    """
    import base64 as _base64

    from sqlalchemy.exc import IntegrityError

    from app.core.security import decrypt_pii
    from app.models.bank_account import BankAccount
    from app.models.transaction import Transaction, TransactionSource
    from app.models.user import User
    from app.services.ingestion import (
        UnsupportedBankError,
        UnsupportedChannelError,
        identify_receipt,
        parse_receipt,
    )
    from app.services.nudge_engine import (
        send_receipt_duplicate_push,
        send_receipt_failed_push,
        send_receipt_processed_push,
    )
    from app.ws_manager import notify_plan

    db = SessionLocal()
    try:
        image_bytes = _base64.b64decode(image_b64)

        # Load user first so we can send failure notifications at any exit point.
        user: User | None = db.get(User, user_id)
        if user is None:
            logger.warning("process_receipt: user not found user=%s", user_id)
            return

        # ── Identify bank + account suffix ────────────────────────────────────
        try:
            identification = identify_receipt(image_bytes)
        except Exception as exc:
            logger.warning(
                "process_receipt: identify_receipt failed user=%s: %s", user_id, type(exc).__name__
            )
            try:
                send_receipt_failed_push(db, user=user, reason="unrecognised", plan_id=plan_id)
            except Exception:
                logger.exception("process_receipt: send_receipt_failed_push failed")
            return

        if identification is None:
            logger.info("process_receipt: no parser recognised the receipt user=%s", user_id)
            try:
                send_receipt_failed_push(db, user=user, reason="unrecognised", plan_id=plan_id)
            except Exception:
                logger.exception("process_receipt: send_receipt_failed_push failed")
            return

        bank_slug, suffixes = identification
        bank_display = bank_slug.replace("_", " ").title()

        # ── Resolve account + parse in one pass ───────────────────────────────
        # `identify()` returns suffixes from ALL phones on the receipt (both
        # user and counterparty), so multiple accounts may match a suffix.
        # We call `parse()` on each candidate — the first successful parse
        # with a non-None result is the correct account/direction.
        candidates = (
            db.query(BankAccount)
            .filter(
                BankAccount.plan_id == plan_id,
                BankAccount.bank_slug == bank_slug,
            )
            .all()
        )

        account: BankAccount | None = None
        account_id: str = ""
        parsed = None
        suffix_matched = False  # tracks whether any candidate's number matched a suffix

        for candidate in candidates:
            if candidate.account_number is None:
                continue
            try:
                decrypted = decrypt_pii(candidate.account_number)
            except Exception:
                continue
            if not any(decrypted.endswith(s) for s in suffixes):
                continue
            suffix_matched = True
            try:
                result = parse_receipt(image_bytes, bank_slug, decrypted)
            except (UnsupportedBankError, UnsupportedChannelError, ValueError) as exc:
                logger.warning(
                    # The error's message can quote the receipt.
                    "process_receipt: parse failed bank=%s account=%s: %s",
                    bank_slug,
                    candidate.id,
                    type(exc).__name__,
                )
                continue
            if result is not None:
                account = candidate
                account_id = str(candidate.id)
                parsed = result
                break

        if parsed is None or account is None:
            # Distinguish: did we find a matching account number but parsing failed,
            # or did no account number match the suffix at all?
            failure_reason = "parse_failed" if suffix_matched else "no_account"
            logger.warning(
                "process_receipt: could not resolve account or parse receipt "
                "bank=%s suffixes=%s user=%s reason=%s",
                bank_slug,
                suffixes,
                user_id,
                failure_reason,
            )
            try:
                send_receipt_failed_push(
                    db,
                    user=user,
                    reason=failure_reason,
                    bank_name=bank_display,
                    plan_id=plan_id,
                )
            except Exception:
                logger.exception("process_receipt: send_receipt_failed_push failed")
            return

        # ── Dedup by external_ref ─────────────────────────────────────────────
        if parsed.transaction_ref:
            existing = (
                db.query(Transaction)
                .filter(
                    Transaction.account_id == account_id,
                    Transaction.external_ref == parsed.transaction_ref,
                )
                .first()
            )
            if existing is not None:
                logger.info(
                    "process_receipt: duplicate ref=%s account=%s — skipping",
                    parsed.transaction_ref,
                    account_id,
                )
                try:
                    send_receipt_duplicate_push(
                        db,
                        user=user,
                        bank_name=bank_display,
                        amount=abs(parsed.amount),
                        transaction_id=str(existing.id),
                        plan_id=plan_id,
                    )
                except Exception:
                    logger.exception("process_receipt: send_receipt_duplicate_push failed")
                return

        # ── Build transaction ─────────────────────────────────────────────────
        signed_amount = -parsed.amount if parsed.transaction_type == "debit" else parsed.amount
        narration = parsed.narration or f"{bank_display} {parsed.transaction_type.capitalize()}"
        tx_date = parsed.transaction_date or datetime.now(UTC)

        from app.services.categorization import clean_narration

        tx = Transaction(
            plan_id=plan_id,
            created_by=user_id,
            account_id=account_id,
            date=tx_date,
            amount=signed_amount,
            narration=narration,
            cleaned_narration=clean_narration(narration),
            type=parsed.transaction_type,
            balance_after=parsed.balance,
            source=TransactionSource.receipt,
            external_ref=parsed.transaction_ref,
        )
        db.add(tx)
        account.last_synced_at = datetime.now(UTC)

        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            logger.warning(
                "process_receipt: integrity error bank=%s account=%s",
                bank_slug,
                account_id,
            )
            return

        tx_id = str(tx.id)
        logger.info(
            "process_receipt: bank=%s account=%s tx=%s",
            bank_slug,
            account_id,
            tx_id,
        )

        # ── Categorize & notify ───────────────────────────────────────────────
        try:
            cast(CeleryTask, categorize_transactions).delay([tx_id])
        except Exception:
            logger.exception("process_receipt: failed to enqueue categorize_transactions")

        notify_plan(db, plan_id, ["transactions", "budget", "accounts"])
        send_receipt_processed_push(
            db,
            user=user,
            bank_name=bank_display,
            amount=abs(signed_amount),
            direction=parsed.transaction_type,
            transaction_id=tx_id,
            plan_id=plan_id,
        )

    except Exception:
        db.rollback()
        logger.exception("process_receipt: unexpected error user=%s", user_id)
        raise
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
