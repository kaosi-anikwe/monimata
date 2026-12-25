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

"""Age of money: how long money sat in the Plan before it was spent.

Every payment spends the oldest money first. Its age is how long that money
had been there, and the Plan's is the average over the last ``PAYMENTS``
payments. The Plan's accounts are one pot: a Transfer is neither money in nor
a payment, and an adjustment moves money without being a payment.

What an account already held when MoniMata first knew about it came in then:
nobody knows how old it is.
"""

from __future__ import annotations

from collections import defaultdict, deque
from dataclasses import dataclass
from datetime import date, datetime

from sqlalchemy.orm import Session

from app.core import clock
from app.models.bank_account import BankAccount
from app.models.transaction import (
    STARTING_BALANCE,
    Transaction,
    TransactionSource,
    counts_in_plan,
)
from app.services.reports import span

# Payments it's averaged over, so one doesn't swing it.
PAYMENTS = 10
_DAY = 86_400


@dataclass(frozen=True)
class Move:
    at: datetime
    amount: int
    is_payment: bool


@dataclass
class Age:
    """How old money was at the end of a month, or is now."""

    month: date
    # None until there have been enough payments.
    days: int | None = None
    # Against the month before. None when it has no age.
    change: int | None = None


class Pot:
    """The Plan's money, oldest first."""

    def __init__(self) -> None:
        self._money: deque[tuple[datetime, int]] = deque()
        # Spent beyond what there was. The next money in covers it first.
        self._short = 0

    def put(self, at: datetime, amount: int) -> None:
        covered = min(amount, self._short)
        self._short -= covered
        if amount > covered:
            self._money.append((at, amount - covered))

    def take(self, at: datetime, amount: int) -> float:
        """Spend the oldest money, and say how many days old it was."""
        left, age = amount, 0.0
        while left and self._money:
            since, there = self._money[0]
            part = min(left, there)
            age += part * max(0.0, (at - since).total_seconds()) / _DAY
            left -= part
            if part == there:
                self._money.popleft()
            else:
                self._money[0] = (since, there - part)
        self._short += left
        return age / amount


def _moves(db: Session, plan_id: str) -> list[Move]:
    """Everything that moved the Plan's money, oldest first."""
    moves: list[Move] = []
    starts: dict[str, tuple[datetime, int]] = {}
    history: dict[str, list[tuple[datetime, int, int | None]]] = defaultdict(list)
    for account_id, starts_at, at, amount, balance, source, narration, transfer, counts in (
        db.query(
            Transaction.account_id,
            BankAccount.starts_at,
            Transaction.date,
            Transaction.amount,
            Transaction.balance_after,
            Transaction.source,
            Transaction.narration,
            Transaction.transfer_id,
            counts_in_plan(),
        )
        .join(BankAccount, BankAccount.id == Transaction.account_id)
        .filter(Transaction.plan_id == plan_id)
        .order_by(Transaction.date, Transaction.created_at)
    ):
        starts.setdefault(account_id, (starts_at, 0))
        if narration == STARTING_BALANCE:
            starts[account_id] = (starts_at, amount)
            continue
        if not counts:
            history[account_id].append((at, amount, balance))
        if transfer is None and amount:
            is_payment = amount < 0 and source != TransactionSource.system
            moves.append(Move(at, amount, is_payment))

    for account_id, (starts_at, held) in starts.items():
        before = history.get(account_id)
        if not before:
            moves.append(Move(starts_at, held, False))
            continue
        # With history, what the account held comes first of all. The bank
        # printed it, or it follows from the starting balance.
        moved = 0
        opening: int | None = None
        for _, amount, balance in before:
            moved += amount
            if opening is None and balance is not None:
                opening = balance - moved
        if opening is None:
            opening = held - moved
        moves.append(Move(before[0][0], opening, False))
        # What the history misses came or went by the Start Date.
        moves.append(Move(starts_at, held - opening - moved, False))

    # Some statements have days without times. Money in goes first on those,
    # so a payment isn't made from money that seems not to be there yet.
    return sorted((m for m in moves if m.amount), key=lambda m: (m.at, m.amount < 0))


def age_of_money(
    db: Session, plan_id: str, count: int | None
) -> tuple[list[Age], date | None, int]:
    """The last ``count`` months, or all of them when None; the first with an
    age; and how many more payments it takes until there's one."""
    pot = Pot()
    last: deque[float] = deque(maxlen=PAYMENTS)
    by_month: dict[date, int] = {}
    for move in _moves(db, plan_id):
        if move.amount > 0:
            pot.put(move.at, move.amount)
            continue
        age = pot.take(move.at, -move.amount)
        if move.is_payment:
            last.append(age)
            if len(last) == PAYMENTS:
                by_month[clock.month_of(move.at)] = round(sum(last) / PAYMENTS)

    first = min(by_month, default=None)
    ages: list[Age] = []
    days: int | None = None
    wanted = span(first, count)
    for m in span(first, None):
        # A month without payments ends as the one before it did.
        before, days = days, by_month.get(m, days)
        if m in wanted:
            change = days - before if days is not None and before is not None else None
            ages.append(Age(m, days, change))
    return ages, first, PAYMENTS - len(last)
