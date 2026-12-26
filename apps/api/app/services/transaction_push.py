# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""The push for each Transaction that arrives without the user.

Every member of the Plan hears of what comes in by itself: a Bank Alert, whoever
forwarded it, and what MoniMata adds from a repeat. What a user brought in is
theirs already: nothing pushes for one added by hand or for alerts they just gave
an account, a file they shared answers only them, and a statement has its one
Update.

Once any member acts on the Transaction, its push goes from everyone's phones
(``SentPush``, ``withdraw_sent``), and from what still waits.

It says how much and who it was with, then where MoniMata filed it. The buttons
follow: confirm or change a Prediction, choose a Category, assign Income, change
what the user's rule filed. What only Review can ask opens it there. It isn't
listed on the Nudges page, since the Transactions tab has it.

In quiet hours it waits (``WaitingPush``). When they end, one that waited alone is
pushed as usual, and several make one push that counts them.
"""

from __future__ import annotations

import logging
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Literal

from sqlalchemy import delete
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core.clock import current_month
from app.core.money import format_money
from app.models.plan import Plan, PlanMember
from app.models.sent_push import SentPush
from app.models.transaction import Transaction, TransactionSource
from app.models.user import User
from app.models.waiting_push import WaitingPush
from app.services import review, transfers
from app.services.budget_engine import Ledger
from app.services.categorization import merchant_name
from app.services.categorization.merchants import is_bank_charge, is_withdrawal
from app.services.passes import ConfirmPass
from app.services.plans import is_running
from app.services.push_service import Push, push_to_user, withdraw
from app.services.update_copy import TRANSACTION_TITLES, Voice, say, voice_of

logger = logging.getLogger(__name__)

# The app's sets of buttons (``features/nudges/buttons.ts``).
Buttons = Literal["tx_confirm", "tx_choose", "tx_change", "tx_assign"]


# ── What it says ─────────────────────────────────────────────────────────────


@dataclass
class _Body:
    """``hidden`` is for a phone that hides amounts; the same when None."""

    text: str
    hidden: str | None = None
    buttons: Buttons | None = None
    # What Review opens on, when it's the one that asks.
    in_review: Transaction | None = None


def _title(db: Session, tx: Transaction, currency: str) -> tuple[str, str]:
    """With the amount, and without."""
    name = tx.display_name
    typed = tx.source == TransactionSource.manual
    if tx.transfer_id is not None:
        other = transfers.other_half(db, tx)
        into = other if other is not None and tx.type == "debit" else tx
        key, name = "moved", into.account.alias or into.account.institution
    elif is_bank_charge(tx):
        key = "charge"
    elif is_withdrawal(tx):
        key = "withdrawn"
    elif typed and not tx.narration:
        key = "spent" if tx.type == "debit" else "received"
    elif tx.type == "credit":
        key = "from"
    elif merchant_name(name) is not None:
        key = "at"
    else:
        key = "for" if typed else "to"
    shown, hidden = TRANSACTION_TITLES[key]
    amount = format_money(tx.amount, currency)
    return shown.format(amount=amount, name=name), hidden.format(name=name)


def _filed(db: Session, tx: Transaction, currency: str, voice: Voice) -> _Body:
    """It has a Category: MoniMata's Prediction, or a settled one."""
    assert tx.category is not None
    category = tx.category.name
    key = "predicted" if tx.predicted else "filed"
    buttons: Buttons = "tx_confirm" if tx.predicted else "tx_change"
    if tx.type == "credit":
        return _Body(say(f"tx_refund_{key}", voice, category=category), buttons=buttons)
    left = Ledger.load(db, tx.plan_id).category(str(tx.category_id), current_month()).available
    return _Body(
        say(
            f"tx_{key}_over" if left < 0 else f"tx_{key}",
            voice,
            category=category,
            left=format_money(left, currency),
        ),
        say(f"tx_{key}_hidden", voice, category=category),
        buttons,
    )


def _from_us(db: Session, tx: Transaction) -> Transaction | None:
    """The money out this money in may be the other half of. Review asks about
    that one."""
    if tx.type != "credit" or tx.category_id is not None or tx.confirmed_at is not None:
        return None
    halves = transfers.possible_halves(db, str(tx.plan_id), [tx]).get(str(tx.id), [])
    return next((h for h in halves if transfers.could_be_half(h)), None)


def _body(db: Session, tx: Transaction, currency: str, voice: Voice) -> _Body:
    if not tx.counts:
        account = tx.account.alias or tx.account.institution
        return _Body(say("tx_history", voice, account=account))
    if tx.transfer_id is not None:
        other = transfers.other_half(db, tx)
        out = other if other is not None and tx.type == "credit" else tx
        account = out.account.alias or out.account.institution
        return _Body(say("tx_transferred", voice, account=account))
    if tx.to_review:
        about = review.Questions(db, str(tx.plan_id), [tx]).about(tx)
        if about in ("duplicate", "transfer"):
            return _Body(say(f"tx_ask_{about}", voice), in_review=tx)
    elif (half := _from_us(db, tx)) is not None:
        return _Body(say("tx_ask_transfer", voice), in_review=half)
    if tx.is_split:
        return _Body(say("tx_split", voice, n=len(tx.splits)))
    if tx.category_id is not None:
        return _filed(db, tx, currency, voice)
    if tx.type == "debit":
        return _Body(say("tx_no_category", voice), buttons="tx_choose")
    if tx.possible_refund:
        return _Body(say("tx_ask_refund", voice), in_review=tx)
    ready = Ledger.load(db, tx.plan_id).ready_to_assign(current_month())
    without = say("tx_income_hidden", voice)
    if ready <= 0:
        return _Body(without)
    return _Body(say("tx_income", voice, ready=format_money(ready, currency)), without, "tx_assign")


def _tag(tx_id: str) -> str:
    return f"transaction-{tx_id}"


def push_for(db: Session, user: User, tx: Transaction) -> Push:
    """What ``user`` is told about a Transaction, as it's filed now."""
    plan = db.get(Plan, tx.plan_id)
    assert plan is not None
    voice = voice_of(user.nudge_settings)
    title, title_hidden = _title(db, tx, plan.currency)
    body = _body(db, tx, plan.currency, voice)
    before = say("tx_repeat", voice) if tx.from_repeat else ""
    return Push(
        title=title,
        body=before + body.text,
        title_hidden=title_hidden,
        body_hidden=before + (body.text if body.hidden is None else body.hidden),
        channel="transactions",
        data={
            "kind": "transaction",
            # What takes it off the phone again.
            "tag": _tag(str(tx.id)),
            "user_id": str(user.id),
            "plan_id": str(tx.plan_id),
            "screen": "review" if body.in_review else "transaction",
            "transaction_id": str((body.in_review or tx).id),
            "account_id": str(tx.account_id),
            # What the push says, so that's what its Confirm files it under.
            "category_id": str(tx.category_id) if tx.category_id else None,
        },
        buttons=body.buttons,
        stack=f"account-{tx.account_id}",
        confirm_pass=ConfirmPass(
            user_id=str(user.id),
            plan_id=str(tx.plan_id),
            transaction_id=str(tx.id),
            category_id=str(tx.category_id),
        ).seal()
        if body.buttons == "tx_confirm"
        else None,
    )


def _overnight(user: User, plan_id: str, txs: list[Transaction]) -> Push:
    """One push for what came in during quiet hours."""
    settings = user.nudge_settings or {}
    overnight = settings.get("quiet_hours_start", "23:00") > settings.get(
        "quiet_hours_end", "07:00"
    )
    waiting = sum(tx.to_review for tx in txs)
    voice = voice_of(settings)
    return Push(
        title=f"{len(txs)} transactions came in "
        + ("overnight" if overnight else "during your quiet hours"),
        body=say("tx_overnight_waiting", voice, n=waiting)
        if waiting
        else say("tx_overnight_filed", voice),
        channel="transactions",
        data={
            "kind": "transaction",
            "user_id": str(user.id),
            "plan_id": plan_id,
            "screen": "review" if waiting else "transactions",
        },
    )


# ── Sending it ───────────────────────────────────────────────────────────────


def _wanted(user: User) -> bool:
    return bool((user.nudge_settings or {}).get("transactions_push", True))


def _quiet(user: User) -> bool:
    from app.services.nudge_engine import is_quiet

    return is_quiet(user)


def tell(db: Session, user_id: str, txs: Iterable[Transaction], *, asked: bool = False) -> None:
    """Push each Transaction to the user, or keep it for after their quiet
    hours. History isn't in the Plan, and isn't news, nor is what a repeat adds to
    a locked one. Commits, and never raises: the Transactions stand whatever
    happens to their pushes.

    ``asked`` is for one the user just shared: they're told at once, whatever it
    is and whether or not they turned these pushes off."""
    try:
        user = db.get(User, user_id)
        if user is None or not (asked or _wanted(user)):
            return
        news = [tx for tx in txs if asked or (tx.counts and is_running(db, str(tx.plan_id)))]
        if not asked and _quiet(user):
            for tx in news:
                db.execute(
                    insert(WaitingPush)
                    .values(user_id=str(user.id), transaction_id=str(tx.id))
                    .on_conflict_do_nothing()
                )
        else:
            for tx in news:
                # Written down first, so someone acting on it meanwhile finds it.
                db.execute(
                    insert(SentPush)
                    .values(
                        user_id=str(user.id),
                        transaction_id=str(tx.id),
                        created_at=datetime.now(UTC),
                    )
                    .on_conflict_do_nothing()
                )
            db.commit()
            for tx in news:
                push_to_user(db, user, push_for(db, user, tx))
        db.commit()
    except Exception:
        db.rollback()
        logger.exception("transaction push failed for user=%s", user_id)


def tell_members(db: Session, txs: Iterable[Transaction]) -> None:
    """The same, for everyone in each Transaction's Plan."""
    by_plan: dict[str, list[Transaction]] = {}
    for tx in txs:
        by_plan.setdefault(str(tx.plan_id), []).append(tx)
    for plan_id, news in by_plan.items():
        members = db.query(PlanMember.user_id).filter(PlanMember.plan_id == plan_id).all()
        for (user_id,) in members:
            tell(db, str(user_id), news)


# ── Taking it back ───────────────────────────────────────────────────────────

# Nobody leaves a push on their phone longer.
SENT_KEPT_FOR = timedelta(days=30)


def withdraw_soon(tx_ids: Iterable[str]) -> None:
    """Somebody acted on these: have the worker take their pushes off every
    member's phones. Call once that's committed. Never raises."""
    ids = sorted(set(map(str, tx_ids)))
    if not ids:
        return
    try:
        from app.worker.tasks import withdraw_pushes

        withdraw_pushes.delay(ids)  # type: ignore[attr-defined]
    except Exception:
        logger.exception("failed to enqueue withdraw_pushes")


def withdraw_sent(db: Session, tx_ids: list[str]) -> None:
    """Take the pushes about these off the phones they went to, and drop the
    ones waiting for quiet hours to end. Commits."""
    db.query(WaitingPush).filter(WaitingPush.transaction_id.in_(tx_ids)).delete(
        synchronize_session=False
    )
    sent = db.execute(
        delete(SentPush)
        .where(SentPush.transaction_id.in_(tx_ids))
        .returning(SentPush.user_id, SentPush.transaction_id)
    ).all()
    db.commit()
    tags: dict[str, list[str]] = {}
    for user_id, tx_id in sent:
        tags.setdefault(str(user_id), []).append(_tag(str(tx_id)))
    for user_id, theirs in tags.items():
        user = db.get(User, user_id)
        if user is not None:
            withdraw(db, user, theirs)
    db.commit()


def purge(db: Session) -> None:
    """Forget the pushes too old to still be on a phone."""
    db.query(SentPush).filter(SentPush.created_at < datetime.now(UTC) - SENT_KEPT_FOR).delete(
        synchronize_session=False
    )
    db.commit()


def deliver_waiting(db: Session) -> None:
    """Tell each user whose quiet hours are over what came in during them."""
    user_ids = [str(uid) for (uid,) in db.query(WaitingPush.user_id).distinct()]
    for user_id in user_ids:
        user = db.get(User, user_id)
        if user is None or _quiet(user):
            continue
        rows = (
            db.query(WaitingPush)
            .filter(WaitingPush.user_id == user_id)
            .order_by(WaitingPush.created_at)
            .all()
        )
        by_plan: dict[str, list[Transaction]] = {}
        for row in rows:
            if row.transaction.counts and is_running(db, str(row.transaction.plan_id)):
                by_plan.setdefault(str(row.transaction.plan_id), []).append(row.transaction)
            db.delete(row)
        # Gone before anything is sent, so a failure can't push them twice.
        db.commit()
        if not _wanted(user):
            continue
        for plan_id, txs in by_plan.items():
            if len(txs) == 1:
                tell(db, user_id, txs)
                continue
            try:
                push_to_user(db, user, _overnight(user, plan_id, txs))
                db.commit()
            except Exception:
                db.rollback()
                logger.exception("morning push failed for user=%s", user_id)
