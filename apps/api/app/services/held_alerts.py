# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Bank Alerts MoniMata can't place, and how each account's alerts are doing.

Placing an alert: an alert goes to the one open account at
its bank whose number ends in the alert's digits (or the bank's one open
account when the alert shows none). Otherwise it's held: for an account the
user hasn't added (``unknown``), for more than one account it could be
(``ambiguous``), or for a closed account (``closed``). Held alerts come in
when the account is added, picked or reopened, and go after 30 days. One for a
plan that's locked is neither recorded nor held.

Alert status is judged by evidence: Gmail asking to forward to the
user's address, then the alerts themselves.
"""

from __future__ import annotations

import logging
import statistics
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from typing import Literal

from sqlalchemy import any_, literal
from sqlalchemy.orm import Session

from app.core.security import decrypt_pii
from app.models.bank_account import BankAccount
from app.models.held_alert import HOLD_DAYS, HeldAlert
from app.models.transaction import Transaction, TransactionSource
from app.models.user import User
from app.services.plans import member_plan_ids, running, running_plan_ids

logger = logging.getLogger(__name__)

Reason = Literal["unknown", "ambiguous", "closed"]

# Quiet means no alert for this many of the account's usual gaps, and at least
# QUIET_MIN_DAYS.
QUIET_GAPS = 3
QUIET_MIN_DAYS = 4
# The alerts the usual gap is measured over.
GAP_SAMPLE = 20


def account_number(account: BankAccount) -> str | None:
    """The account's number in clear, read from its encrypted copy.

    Rows written before encryption hold the plain number.
    """
    blob = account.account_number
    if not blob:
        return None
    if blob.isdigit() and len(blob) == 10:
        return blob
    try:
        return decrypt_pii(blob)
    except Exception:
        logger.warning("account %s: could not decrypt its number", account.id)
        return None


def last4_of(account: BankAccount) -> str | None:
    number = account_number(account)
    return number[-4:] if number else None


# ── Placing an alert ─────────────────────────────────────────────────────────


@dataclass
class Placement:
    account: BankAccount | None = None
    reason: Reason | None = None
    account_ids: list[str] = field(default_factory=list)
    # It's for a plan that's locked, so there's nothing to do with it.
    locked: bool = False


def _ends_in(account: BankAccount, digits: str | None) -> bool:
    if not digits:
        return True
    number = account_number(account)
    return bool(number) and number.endswith(digits)  # type: ignore[union-attr]


def place(db: Session, user_id: str, bank_slug: str, digits: str | None) -> Placement:
    """Where an alert from ``bank_slug`` showing ``digits`` belongs."""
    candidates = [
        a
        for a in db.query(BankAccount)
        .filter(
            BankAccount.plan_id.in_(member_plan_ids(user_id)),
            BankAccount.bank_slug == bank_slug,
        )
        .order_by(BankAccount.created_at)
        .all()
        if _ends_in(a, digits)
    ]
    open_ = [a for a in candidates if a.closed_at is None]
    # Two people in a plan can each have an account the alert could be for: it
    # reached this user, so it's theirs.
    if len(open_) > 1 and len(own := [a for a in open_ if a.added_by == user_id]) == 1:
        open_ = own
    # An account in a locked plan still says whose the alert could be: taking it
    # for the one in the other plan could show it to the people in that.
    plans = {row[0] for row in db.execute(running_plan_ids(user_id)).all()}
    likely = open_ or candidates
    if likely and not any(a.plan_id in plans for a in likely):
        return Placement(locked=True)
    if len(open_) == 1:
        return Placement(account=open_[0])
    if len(open_) > 1:
        return Placement(reason="ambiguous", account_ids=[a.id for a in open_])
    if candidates:
        return Placement(reason="closed", account_ids=[a.id for a in candidates])
    return Placement(reason="unknown")


def group_key(alert: HeldAlert) -> str:
    """Held alerts are shown and acted on together, by why and for what."""
    return f"{alert.reason}:{alert.bank_slug}:{alert.account_last4 or ''}"


def hold(
    db: Session,
    user: User,
    placement: Placement,
    *,
    bank_slug: str,
    digits: str | None,
    type_: str,
    amount: int,
    balance_after: int | None,
    currency: str,
    narration: str,
    external_ref: str | None,
    date: datetime,
) -> HeldAlert | None:
    """Keep an alert MoniMata can't place. None when it's already held."""
    from app.ws_manager import notify_user

    assert placement.reason is not None
    if external_ref and (
        db.query(HeldAlert)
        .filter(
            HeldAlert.user_id == user.id,
            HeldAlert.bank_slug == bank_slug,
            HeldAlert.external_ref == external_ref,
        )
        .first()
    ):
        return None
    first_of_its_kind = (
        db.query(HeldAlert)
        .filter(
            HeldAlert.user_id == user.id,
            HeldAlert.reason == placement.reason,
            HeldAlert.bank_slug == bank_slug,
            HeldAlert.account_last4.is_(None)
            if digits is None
            else HeldAlert.account_last4 == digits,
        )
        .first()
        is None
    )
    held = HeldAlert(
        user_id=user.id,
        reason=placement.reason,
        bank_slug=bank_slug,
        account_last4=digits,
        account_ids=placement.account_ids,
        type=type_,
        amount=amount,
        balance_after=balance_after,
        currency=currency,
        narration=narration,
        external_ref=external_ref,
        date=date,
    )
    db.add(held)
    db.commit()
    if first_of_its_kind:
        from app.services.ingestion.registry import get_bank
        from app.services.nudge_engine import send_alert_held

        bank = get_bank(bank_slug)
        bank_name = bank.display_name if bank else bank_slug
        closed = (
            db.get(BankAccount, placement.account_ids[0]) if placement.reason == "closed" else None
        )
        try:
            send_alert_held(
                db,
                user,
                held_key=group_key(held),
                reason=placement.reason,
                bank_name=bank_name,
                account=(closed.alias or closed.institution)
                if closed
                else f"{bank_name} ••{digits}"
                if digits
                else f"a {bank_name} account",
            )
        except Exception:
            logger.exception("hold: send_alert_held failed")
    # The accounts page lists what's waiting.
    notify_user(str(user.id), ["accounts"])
    return held


def release(db: Session, alerts: list[HeldAlert], account: BankAccount, user_id: str) -> int:
    """Bring held alerts in as the account's transactions. Returns how many."""
    from app.services.categorization import clean_narration
    from app.services.expected import give_way, reported_before, stand_in_for
    from app.services.statements import already_on_statement

    # Two members can place a joint account's alerts at the same moment.
    db.query(BankAccount).filter(BankAccount.id == account.id).with_for_update().one()
    added: list[Transaction] = []
    placed = 0
    for alert in sorted(alerts, key=lambda a: a.date):
        signed = -alert.amount if alert.type == "debit" else alert.amount
        duplicate = reported_before(
            db,
            account,
            amount=signed,
            when=alert.date,
            balance=alert.balance_after,
            narration=alert.narration,
            ref=alert.external_ref,
            user_id=user_id,
        )
        if not duplicate and not already_on_statement(
            db, account, amount=signed, when=alert.date, ref=alert.external_ref
        ):
            # What was here ahead of the bank gives way to its alert.
            tx, maybe = stand_in_for(
                db, account, amount=signed, when=alert.date, narration=alert.narration
            )
            if tx is None:
                tx = Transaction(
                    plan_id=account.plan_id,
                    created_by=user_id,
                    account_id=account.id,
                    amount=signed,
                    type=alert.type,
                    narration=alert.narration,
                    cleaned_narration=clean_narration(alert.narration),
                    source=TransactionSource.bank_alert,
                    possible_duplicate_of=maybe.id if maybe else None,
                )
                db.add(tx)
            else:
                give_way(tx, TransactionSource.bank_alert, alert.narration)
                tx.created_by = tx.created_by or user_id
            added.append(tx)
            tx.date = alert.date
            tx.balance_after = alert.balance_after
            tx.external_ref = alert.external_ref
            # When the alert reached MoniMata, not when it was placed, so
            # the account's alert status and usual gap stay true.
            tx.created_at = alert.created_at
            db.flush()
            placed += 1
        db.delete(alert)
    if placed:
        account.last_synced_at = datetime.now(UTC)
    db.commit()
    if added:
        try:
            from app.worker.tasks import categorize_transactions

            # No push: the user has just placed them.
            categorize_transactions.delay([tx.id for tx in added])  # type: ignore[attr-defined]
        except Exception:
            logger.exception("release: failed to enqueue categorize_transactions")
    if placed:
        from app.ws_manager import notify_plan

        notify_plan(db, account.plan_id, ["transactions", "budget", "accounts"])
    return placed


def held_groups(db: Session, user_id: str) -> int:
    """How many rows of held alerts the user has to place."""
    alerts = db.query(HeldAlert).filter(HeldAlert.user_id == user_id)
    return len({group_key(alert) for alert in alerts})


def held_for_new_account(db: Session, user_id: str, account: BankAccount) -> list[HeldAlert]:
    """The unknown-account alerts a newly added account explains."""
    return [
        alert
        for alert in db.query(HeldAlert)
        .filter(
            HeldAlert.user_id == user_id,
            HeldAlert.reason == "unknown",
            HeldAlert.bank_slug == account.bank_slug,
        )
        .all()
        if _ends_in(account, alert.account_last4)
    ]


def held_for_account(db: Session, user_id: str, account_id: str) -> list[HeldAlert]:
    """The alerts held for an account that was closed."""
    return (
        db.query(HeldAlert)
        .filter(
            HeldAlert.user_id == user_id,
            HeldAlert.reason == "closed",
            literal(account_id) == any_(HeldAlert.account_ids),
        )
        .all()
    )


def purge(db: Session) -> int:
    """Forget held alerts older than 30 days."""
    cutoff = datetime.now(UTC) - timedelta(days=HOLD_DAYS)
    gone = db.query(HeldAlert).filter(HeldAlert.created_at < cutoff).delete()
    db.commit()
    return gone


# ── Alert status ─────────────────────────────────────────────────────────────

Status = Literal["not_set_up", "waiting", "working", "quiet"]


@dataclass
class AlertStatus:
    state: Status
    last_alert_at: datetime | None = None
    quiet_days: int | None = None


def alert_times(
    db: Session, account: BankAccount, before: datetime | None = None
) -> list[datetime]:
    """When the account's latest alerts arrived, newest first."""
    times = [
        row[0]
        for row in db.query(Transaction.created_at)
        .filter(
            Transaction.account_id == account.id,
            Transaction.source == TransactionSource.bank_alert,
            *([Transaction.created_at < before] if before else []),
        )
        .order_by(Transaction.created_at.desc())
        .limit(GAP_SAMPLE + 1)
        .all()
    ]
    known = account.known_alert_at
    if known and (before is None or known < before) and (not times or known > times[0]):
        times.insert(0, known)
    return times


def quiet_days(times: list[datetime], now: datetime) -> int | None:
    """Whole days since the last alert, when that's quiet for this account."""
    if not times:
        return None
    since = now - times[0]
    gaps = [(a - b).total_seconds() for a, b in zip(times, times[1:], strict=False)]
    usual = statistics.median(gaps) if gaps else 0.0
    threshold = max(QUIET_GAPS * usual, QUIET_MIN_DAYS * 86_400)
    return since.days if since.total_seconds() >= threshold else None


def alert_status(
    db: Session, account: BankAccount, forwarding_since: datetime | None
) -> AlertStatus:
    """``forwarding_since``: when its member's forwarding was asked for, or
    first worked."""
    times = alert_times(db, account)
    if not times:
        return AlertStatus("waiting" if forwarding_since else "not_set_up")
    days = quiet_days(times, datetime.now(UTC))
    if days is not None:
        return AlertStatus("quiet", times[0], days)
    return AlertStatus("working", times[0])


def alerts_work(db: Session, user_id: str, when: datetime) -> bool:
    """Whether alerts were arriving then for any open account in the user's
    Plans that aren't locked, whichever Member forwards them."""
    accounts = db.query(BankAccount).filter(
        BankAccount.plan_id.in_(running_plan_ids(user_id)), BankAccount.closed_at.is_(None)
    )
    for account in accounts:
        times = alert_times(db, account, before=when)
        if times and quiet_days(times, when) is None:
            return True
    return False


def tell_quiet_accounts(db: Session) -> int:
    """Tell the member whose account it is, once per quiet spell, that its
    alerts have stopped. Returns how many accounts were told about.

    Not in a locked plan, where they're only not recorded. Those count as told,
    so the plan doesn't open again to news of a quiet spell that was ours."""
    from app.models.plan import PlanMember
    from app.services.ingestion.registry import get_bank
    from app.services.nudge_engine import send_alerts_quiet

    now = datetime.now(UTC)
    told = 0
    accounts = db.query(BankAccount).filter(
        BankAccount.closed_at.is_(None), BankAccount.bank_slug.isnot(None)
    )
    accounts.filter(~running(BankAccount.plan_id)).update(
        {"quiet_told_at": now}, synchronize_session=False
    )
    db.commit()
    for account in accounts.filter(running(BankAccount.plan_id)).all():
        bank = get_bank(account.bank_slug or "")
        if bank is None or "email" not in bank.channels:
            continue
        times = alert_times(db, account)
        days = quiet_days(times, now)
        if days is None or (account.quiet_told_at and account.quiet_told_at >= times[0]):
            continue
        account.quiet_told_at = now
        db.commit()
        members = db.query(PlanMember).filter(PlanMember.plan_id == account.plan_id).all()
        for member in [m for m in members if m.user_id == account.added_by] or members:
            user = db.get(User, member.user_id)
            if user is None:
                continue
            try:
                send_alerts_quiet(db, user, account=account, days=days)
            except Exception:
                logger.exception("tell_quiet_accounts: send_alerts_quiet failed")
        told += 1
    return told
