# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Transactions here before the bank reported them.

A Transfer's recorded half, one added from a repeat, and one the user added by
hand or from a receipt all stand for something the bank is going to report. Its alert or statement
row takes their place instead of being added beside them.
"""

from __future__ import annotations

from collections.abc import Iterable
from datetime import datetime, timedelta

from sqlalchemy import exists, or_
from sqlalchemy.orm import Session, aliased

from app.core import clock
from app.models.bank_account import BankAccount
from app.models.transaction import STARTING_BALANCE, Transaction, TransactionSource

# Banks can report a Transfer's two halves a day apart.
HALF_DAYS_APART = 1
# A repeat that falls on a weekend or a holiday is paid some days off its date.
REPEAT_DAYS_APART = 3
# What the user gave MoniMata, ahead of the bank.
FROM_THE_USER = (TransactionSource.manual, TransactionSource.receipt)


def near(when: datetime, days: int) -> tuple[datetime, datetime]:
    """The moments a transaction within ``days`` of ``when`` falls between."""
    day = clock.local_date(when)
    return (
        clock.day_start(day - timedelta(days=days)),
        clock.day_bounds(day + timedelta(days=days))[1],
    )


def _days_apart(tx: Transaction) -> int:
    return REPEAT_DAYS_APART if tx.from_repeat else HALF_DAYS_APART


def other_kind(ref: str, others: Iterable[str]) -> bool:
    """Whether a reference can't be compared with any of the others. One payment
    has several: each bank's own, and the one both banks share."""
    return not any(len(ref) == len(o) and ref.isdigit() == o.isdigit() for o in others)


def other_merchant(repeat: Transaction, narration: str | None) -> bool:
    """Whether the bank's words name a different merchant than the repeat's, so
    the same amount is a coincidence."""
    from app.services.categorization import merchant_name

    if repeat.recorded_half or not narration:
        return False
    ours, theirs = merchant_name(repeat.narration), merchant_name(narration)
    return ours is not None and theirs is not None and ours != theirs


def expected_for(
    db: Session, account: BankAccount, *, amount: int, when: datetime, narration: str | None
) -> Transaction | None:
    """What stands in for the ``amount`` (signed) the bank is now reporting,
    the nearest in time."""
    start, end = near(when, REPEAT_DAYS_APART)
    day = clock.local_date(when)
    found = (
        db.query(Transaction)
        .filter(
            Transaction.account_id == account.id,
            or_(Transaction.recorded_half.is_(True), Transaction.from_repeat.is_(True)),
            Transaction.statement_ref.is_(None),
            Transaction.amount == amount,
            Transaction.date >= start,
            Transaction.date < end,
        )
        .all()
    )
    return min(
        (
            t
            for t in found
            if abs((clock.local_date(t.date) - day).days) <= _days_apart(t)
            and not other_merchant(t, narration)
        ),
        key=lambda t: abs(t.date - when),
        default=None,
    )


def _nearby(
    db: Session, account: BankAccount, *, amount: int, when: datetime, narration: str | None
) -> list[Transaction]:
    """Transactions of ``amount`` in the account within a day of ``when``, on
    the same day when there are any, that don't name another merchant. Nearest
    first."""
    start, end = near(when, HALF_DAYS_APART)
    found = [
        t
        for t in db.query(Transaction).filter(
            Transaction.account_id == account.id,
            Transaction.amount == amount,
            Transaction.date >= start,
            Transaction.date < end,
            Transaction.source != TransactionSource.system,
            Transaction.narration != STARTING_BALANCE,
        )
        if not other_merchant(t, narration)
    ]
    day = clock.local_date(when)
    same_day = [t for t in found if clock.local_date(t.date) == day]
    return sorted(same_day or found, key=lambda t: abs(t.date - when))


def stand_in_for(
    db: Session, account: BankAccount, *, amount: int, when: datetime, narration: str | None
) -> tuple[Transaction | None, Transaction | None]:
    """What gives way to what the bank is now reporting. When it could be any
    of several the user added, none does: the second is the likeliest, for
    Review to ask about."""
    expected = expected_for(db, account, amount=amount, when=when, narration=narration)
    if expected is not None:
        return expected, None
    added = [
        t
        for t in _nearby(db, account, amount=amount, when=when, narration=narration)
        if t.source in FROM_THE_USER
        and t.statement_ref is None
        and not t.recorded_half
        and not t.from_repeat
    ]
    if len(added) == 1:
        return added[0], None
    return None, added[0] if added else None


def reported_before(
    db: Session,
    account: BankAccount,
    *,
    amount: int,
    when: datetime,
    balance: int | None,
    narration: str,
    ref: str | None,
    user_id: str,
) -> bool:
    """Whether an alert has already come in, as when two members both forward a
    joint account's. The bank's reference says so. Banks leave it out of some,
    such as their charges: the same amount at the same moment, leaving the same
    balance, is then the same one. An alert without a balance is only taken for
    one that another member forwarded."""
    here = db.query(Transaction.id).filter(Transaction.account_id == account.id)
    if ref:
        return here.filter(Transaction.external_ref == ref).first() is not None
    same = here.filter(
        Transaction.source == TransactionSource.bank_alert,
        Transaction.amount == amount,
        Transaction.date == when,
    )
    if balance is not None:
        return same.filter(Transaction.balance_after == balance).first() is not None
    return (
        same.filter(
            Transaction.balance_after.is_(None),
            Transaction.narration == narration,
            Transaction.created_by != user_id,
        ).first()
        is not None
    )


def reported_already(db: Session, tx: Transaction) -> Transaction | None:
    """What was there before the user added ``tx``, that may be the same: what
    the bank had reported, and for one from a receipt what they had added by
    hand too. One that another was already asked about isn't."""
    asked = aliased(Transaction)
    taken = {
        str(i)
        for (i,) in db.query(Transaction.id).filter(
            Transaction.account_id == tx.account_id,
            Transaction.amount == tx.amount,
            exists().where(asked.possible_duplicate_of == Transaction.id),
        )
    }
    return next(
        (
            t
            for t in _nearby(db, tx.account, amount=tx.amount, when=tx.date, narration=tx.narration)
            if (t.source != TransactionSource.manual or tx.source == TransactionSource.receipt)
            and str(t.id) != str(tx.id)
            and str(t.id) not in taken
        ),
        None,
    )


def give_way(tx: Transaction, source: TransactionSource, narration: str | None) -> None:
    """Make a stand-in the bank's own transaction. The user's words for a repeat
    stay; MoniMata's own words give way to the bank's."""
    from app.services.categorization import clean_narration

    if narration and (tx.recorded_half or not tx.narration):
        tx.narration = narration
        tx.cleaned_narration = clean_narration(narration)
    tx.recorded_half = False
    tx.from_repeat = False
    tx.source = source
