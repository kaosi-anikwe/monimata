# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Transactions that repeat.

A repeat is a schedule. Each new transaction copies the latest one of the
repeat: its account, amount, description, category or split, and memo, and both
halves of a Transfer. A daily Celery beat job adds the ones that have come due,
and setting a repeat adds one that's due today at once. Every one added moves
``next_due`` on, so running twice adds nothing twice.

The bank then reports the same payment. Its alert or statement takes the
repeat's place (``app.services.expected``); when it came first, it's used
instead of adding another.
"""

from __future__ import annotations

import logging
from collections import defaultdict
from datetime import date, timedelta

from dateutil.relativedelta import relativedelta
from sqlalchemy.orm import Session

from app.core import clock
from app.models.bank_account import BankAccount
from app.models.recurring_rule import RecurringRule
from app.models.transaction import Transaction, TransactionSource
from app.services import transfers
from app.services.categorization import merchant_name
from app.services.expected import REPEAT_DAYS_APART
from app.ws_manager import notify_plan

logger = logging.getLogger(__name__)

_DAYS = {"daily": 1, "weekly": 7, "biweekly": 14}
_MONTHS = {"monthly": 1, "yearly": 12}


class EndsTooSoon(Exception):
    """The end date comes before the next one is due."""

    def __init__(self, next_due: date) -> None:
        self.next_due = next_due


def due_after(frequency: str, starts_on: date, after: date) -> date:
    """The first date later than ``after`` in a schedule from ``starts_on``."""
    if after < starts_on:
        return starts_on
    if frequency in _DAYS:
        step = _DAYS[frequency]
        return starts_on + timedelta(days=((after - starts_on).days // step + 1) * step)
    step = _MONTHS[frequency]
    months = (after.year - starts_on.year) * 12 + after.month - starts_on.month
    count = months // step
    while (due := starts_on + relativedelta(months=count * step)) <= after:
        count += 1
    return due


def latest(db: Session, rule: RecurringRule) -> Transaction | None:
    """The one the next will copy. Of a Transfer, the half that left."""
    tx = (
        db.query(Transaction)
        .filter(Transaction.recurrence_id == rule.id)
        .order_by(Transaction.date.desc(), Transaction.created_at.desc())
        .first()
    )
    if tx is not None and tx.amount > 0 and (other := transfers.other_half(db, tx)) is not None:
        return other
    return tx


def _halves(db: Session, tx: Transaction) -> list[Transaction]:
    other = transfers.other_half(db, tx)
    return [tx] if other is None else [tx, other]


def set_repeat(
    db: Session, tx: Transaction, frequency: str, ends_on: date | None, today: date
) -> None:
    """Make ``tx`` repeat, or change how the repeat it's part of goes on.

    A new schedule counts from the latest transaction, and starts from today:
    days that have already passed are left as they are. One due today is added
    now. Flushes.
    """
    rule = db.get(RecurringRule, tx.recurrence_id) if tx.recurrence_id else None
    if rule is None or rule.frequency != frequency:
        last = tx if rule is None else latest(db, rule) or tx
        starts_on = clock.local_date(last.date)
        next_due = due_after(frequency, starts_on, max(starts_on, today - timedelta(days=1)))
    else:
        starts_on, next_due = rule.starts_on, rule.next_due
    if ends_on is not None and ends_on < next_due:
        raise EndsTooSoon(next_due)
    if rule is None:
        rule = RecurringRule(plan_id=tx.plan_id)
        db.add(rule)
    rule.frequency = frequency
    rule.starts_on = starts_on
    rule.next_due = next_due
    rule.ends_on = ends_on
    db.flush()
    for half in _halves(db, tx):
        half.recurrence_id = rule.id
    db.flush()
    generate_for_rule(db, rule, today)


def is_only_one(db: Session, tx: Transaction) -> bool:
    """Whether the repeat ``tx`` is part of has no other transaction to copy."""
    halves = [t.id for t in _halves(db, tx)]
    return (
        db.query(Transaction.id)
        .filter(Transaction.recurrence_id == tx.recurrence_id, Transaction.id.notin_(halves))
        .first()
        is None
    )


def stop(db: Session, tx: Transaction) -> None:
    """Stop the repeat ``tx`` is part of. Its transactions stay. Flushes."""
    rule = db.get(RecurringRule, tx.recurrence_id) if tx.recurrence_id else None
    if rule is not None:
        db.delete(rule)
        db.flush()


def stop_in_account(db: Session, account: BankAccount) -> None:
    """Stop what repeats in an account that's closing or being deleted. Flushes."""
    for rule in db.query(RecurringRule).filter(RecurringRule.plan_id == account.plan_id).all():
        last = latest(db, rule)
        if last is not None and any(h.account_id == account.id for h in _halves(db, last)):
            db.delete(rule)
    db.flush()


def _file_like(tx: Transaction, last: Transaction) -> None:
    """Give ``tx`` the category or split of ``last``, and its memo."""
    tx.category_id = last.category_id
    tx.categorization_source = last.categorization_source
    tx.category_confidence = last.category_confidence
    # Filed like the last one, which is all anyone confirmed.
    tx.unconfirm()
    tx.confirmed_at = clock.now() if last.confirmed_at else None
    tx.possible_refund = False
    tx.is_split = last.is_split
    tx.splits = transfers.copy_splits(last)
    tx.memo = tx.memo or last.memo


def _is_next(tx: Transaction, last: Transaction) -> bool:
    """Whether what the bank reported, of the right amount near the right day,
    is the next of the repeat and not another payment that happens to match."""
    if tx.source == TransactionSource.manual or tx.recurrence_id is not None:
        return False
    if transfers.filed_by_user(tx) and tx.category_id != last.category_id:
        return False
    merchant = merchant_name(last.narration)
    return merchant is None or merchant == merchant_name(tx.narration)


def _reported(db: Session, rule: RecurringRule, last: Transaction, due: date) -> Transaction | None:
    """The one due on ``due``, when the bank had it first."""
    near = transfers.matches(
        db,
        rule.plan_id,
        amount=last.amount,
        when=clock.day_start(due),
        account_id=last.account_id,
        days=REPEAT_DAYS_APART,
    )
    return next((t for t in near if _is_next(t, last)), None)


def coming_up(db: Session, plan_id: str, month: date) -> dict[str, list[tuple[date, int]]]:
    """The spending repeats still have to add in ``month``, for each category:
    the day and amount of each, as the next copies the latest."""
    start = month.replace(day=1)
    end = start + relativedelta(months=1, days=-1)
    rules = (
        db.query(RecurringRule)
        .filter(RecurringRule.plan_id == plan_id, RecurringRule.next_due <= end)
        .all()
    )
    found: defaultdict[str, list[tuple[date, int]]] = defaultdict(list)
    for rule in rules:
        last = latest(db, rule)
        if last is None or last.type != "debit" or last.account.closed_at is not None:
            continue
        parts: list[tuple[str | None, int]]
        if last.is_split:
            parts = [(split.category_id, split.amount) for split in last.splits]
        else:
            parts = [(last.category_id, -last.amount)]
        filed = [(category_id, amount) for category_id, amount in parts if category_id]
        if not filed:
            continue
        due = rule.next_due
        if _reported(db, rule, last, due) is not None:
            due = due_after(rule.frequency, rule.starts_on, due)
        until = min(end, rule.ends_on or end)
        while due <= until:
            if due >= start:
                for category_id, amount in filed:
                    found[category_id].append((due, amount))
            due = due_after(rule.frequency, rule.starts_on, due)
    return found


def _add(db: Session, rule: RecurringRule, last: Transaction, due: date) -> Transaction | None:
    """Returns the one MoniMata wrote, or None when the bank had reported it."""
    when = clock.day_start(due)
    other = transfers.other_half(db, last)
    if other is not None:
        out = transfers.add(
            db,
            last.account,
            other.account,
            amount=abs(last.amount),
            when=when,
            memo=last.memo,
            user_id=None,
            repeat_id=rule.id,
        )
        return next((h for h in _halves(db, out) if h.from_repeat), None)
    reported = _reported(db, rule, last, due)
    if reported is not None:
        reported.recurrence_id = rule.id
        if last.narration:
            reported.narration = last.narration
            reported.cleaned_narration = last.cleaned_narration
        if not transfers.filed_by_user(reported):
            _file_like(reported, last)
        db.flush()
        return None
    tx = Transaction(
        plan_id=rule.plan_id,
        account_id=last.account_id,
        date=when,
        amount=last.amount,
        # MoniMata writes this one, and only the bank's own text is tidied.
        narration=last.display_name if last.narration else last.narration,
        cleaned_narration=last.cleaned_narration,
        merchant=last.merchant,
        type=last.type,
        source=TransactionSource.manual,
        recurrence_id=rule.id,
        from_repeat=True,
    )
    _file_like(tx, last)
    db.add(tx)
    db.flush()
    return tx


def generate_for_rule(
    db: Session, rule: RecurringRule, today: date
) -> tuple[int, list[Transaction]]:
    """Add every transaction of the repeat due by ``today``. Returns how many
    were due, and those the bank hadn't reported yet.

    Deletes the repeat once its end has passed, or when there's nothing left to
    copy: its transactions were deleted, or an account it uses is closed.
    Flushes.
    """
    due = 0
    new: list[Transaction] = []
    while rule.next_due <= today and not (rule.ends_on and rule.next_due > rule.ends_on):
        last = latest(db, rule)
        if last is None or any(h.account.closed_at is not None for h in _halves(db, last)):
            db.delete(rule)
            db.flush()
            return due, new
        tx = _add(db, rule, last, rule.next_due)
        due += 1
        if tx is not None:
            new.append(tx)
        rule.next_due = due_after(rule.frequency, rule.starts_on, rule.next_due)
    if rule.ends_on and rule.next_due > rule.ends_on:
        db.delete(rule)
    db.flush()
    return due, new


def generate_due_transactions(db: Session, today: date | None = None) -> int:
    """Add what every repeat has due, and push what's new. Commits one repeat at
    a time, so one that fails is logged without stopping the others."""
    from app.services.transaction_push import tell_members

    today = today or clock.today()
    rule_ids = [
        rid for (rid,) in db.query(RecurringRule.id).filter(RecurringRule.next_due <= today).all()
    ]
    total = 0
    for rule_id in rule_ids:
        rule = db.get(RecurringRule, rule_id)
        if rule is None:
            continue
        plan_id = rule.plan_id
        try:
            added, new = generate_for_rule(db, rule, today)
            db.commit()
        except Exception:
            db.rollback()
            logger.exception("Repeat failed for rule=%s", rule_id)
            continue
        total += added
        if added:
            notify_plan(db, plan_id, ["transactions", "budget", "accounts"])
        tell_members(db, new)
    return total
