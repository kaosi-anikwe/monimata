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

"""Transactions MoniMata wrote down before the bank reported them.

A Transfer's recorded half, and one added from a repeat, stand in for something
the bank is going to report. Its alert or statement row takes their place
instead of being added beside them.
"""

from __future__ import annotations

from datetime import datetime, timedelta

from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core import clock
from app.models.bank_account import BankAccount
from app.models.transaction import Transaction, TransactionSource

# Banks can report a Transfer's two halves a day apart.
HALF_DAYS_APART = 1
# A repeat that falls on a weekend or a holiday is paid some days off its date.
REPEAT_DAYS_APART = 3


def near(when: datetime, days: int) -> tuple[datetime, datetime]:
    """The moments a transaction within ``days`` of ``when`` falls between."""
    day = clock.local_date(when)
    return (
        clock.day_start(day - timedelta(days=days)),
        clock.day_bounds(day + timedelta(days=days))[1],
    )


def _days_apart(tx: Transaction) -> int:
    return REPEAT_DAYS_APART if tx.from_repeat else HALF_DAYS_APART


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
