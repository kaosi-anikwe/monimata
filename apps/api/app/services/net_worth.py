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

"""What the user's accounts held at the end of each month.

From its Start Date on, an account's balance is every transaction that counts
(ADR 0008). Before that it's the last one the bank printed on a statement, so
Net worth goes back as far as the statements do. A month before anything is
known about an account leaves it out, rather than taking it for empty.

A fresh start moves the Start Date, not what the account held: between its
first one and the latest, the balance is what had moved since the first.
"""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass, field
from datetime import date, datetime

from sqlalchemy import and_, func, not_, or_
from sqlalchemy.orm import Session

from app.core import clock
from app.core.clock import sql_month
from app.models.bank_account import BankAccount
from app.models.transaction import (
    STARTING_BALANCE,
    Transaction,
    TransactionSource,
    counts_in_plan,
)
from app.services.reports import span


@dataclass
class Printed:
    """A balance a bank printed, after a transaction of the account's."""

    at: datetime
    amount: int
    balance: int


@dataclass
class Worth:
    """What the accounts held at the end of a month, or hold now."""

    month: date
    # By account, for the ones known by then.
    balances: dict[str, int] = field(default_factory=dict)
    # Money that came or went in the month. None when nothing was known
    # before it. An account that became known in it only adds what moved
    # since: what it already held isn't new.
    change: int | None = None

    @property
    def total(self) -> int:
        return sum(self.balances.values())


def _began(account: BankAccount) -> datetime:
    return account.first_starts_at or account.starts_at


def _printed(db: Session, account_ids: list[str]) -> dict[str, list[Printed]]:
    """The balances printed before each account's first Start Date: the first
    of all, then each month's last. Oldest first."""
    before = and_(
        Transaction.account_id.in_(account_ids),
        Transaction.balance_after.is_not(None),
        Transaction.date < func.coalesce(BankAccount.first_starts_at, BankAccount.starts_at),
    )
    rows = (
        db.query(
            Transaction.account_id, Transaction.date, Transaction.amount, Transaction.balance_after
        )
        .join(BankAccount, BankAccount.id == Transaction.account_id)
        .filter(before)
    )
    month = sql_month(Transaction.date)
    # Of a day's, the one added last is the last: statements are read in order.
    firsts = rows.distinct(Transaction.account_id).order_by(
        Transaction.account_id, Transaction.date, Transaction.created_at
    )
    lasts = rows.distinct(Transaction.account_id, month).order_by(
        Transaction.account_id, month, Transaction.date.desc(), Transaction.created_at.desc()
    )
    found: dict[str, list[Printed]] = defaultdict(list)
    for account_id, at, amount, balance in [*firsts, *lasts]:
        found[str(account_id)].append(Printed(at, amount, balance))
    return found


def _before_fresh_start(
    db: Session, account_ids: list[str]
) -> tuple[dict[str, dict[date, int]], dict[str, int]]:
    """What moved in each month between an account's first Start Date and its
    latest, and what it held at the first. A fresh start's own starting balance
    repeats what had moved by then."""
    month = sql_month(Transaction.date)
    is_start = Transaction.narration == STARTING_BALANCE
    first = func.coalesce(BankAccount.first_starts_at, BankAccount.starts_at)
    moved: dict[str, dict[date, int]] = defaultdict(dict)
    started: dict[str, int] = {}
    for account_id, m, starting, amount in (
        db.query(Transaction.account_id, month, is_start, func.sum(Transaction.amount))
        .join(BankAccount, BankAccount.id == Transaction.account_id)
        .filter(
            Transaction.account_id.in_(account_ids),
            BankAccount.first_starts_at.is_not(None),
            not_(counts_in_plan()),
            or_(
                Transaction.date >= first,
                and_(
                    Transaction.source == TransactionSource.manual,
                    func.date(clock.local(Transaction.date)) >= func.date(clock.local(first)),
                ),
            ),
            or_(not_(is_start), Transaction.date <= first),
        )
        .group_by(Transaction.account_id, month, is_start)
    ):
        of_account = moved[str(account_id)]
        of_account[m] = of_account.get(m, 0) + int(amount)
        if starting:
            started[str(account_id)] = int(amount)
    return moved, started


def net_worth(db: Session, plan_id: str, count: int | None) -> tuple[list[Worth], date | None]:
    """The last ``count`` months, or all of them when None, and the first one
    anything is known about."""
    accounts = (
        db.query(BankAccount)
        .filter(BankAccount.plan_id == plan_id, BankAccount.exclude_from_net_worth.is_(False))
        .all()
    )
    if not accounts:
        return [Worth(m) for m in span(None, count)], None
    ids = [a.id for a in accounts]
    printed = _printed(db, ids)
    earlier, started = _before_fresh_start(db, ids)
    again = {a.id for a in accounts if a.first_starts_at is not None}
    moved: dict[str, dict[date, int]] = defaultdict(dict)
    month = sql_month(Transaction.date)
    is_start = Transaction.narration == STARTING_BALANCE
    for account_id, m, starting, amount in (
        db.query(Transaction.account_id, month, is_start, func.sum(Transaction.amount))
        .join(BankAccount, BankAccount.id == Transaction.account_id)
        .filter(Transaction.account_id.in_(ids), counts_in_plan())
        .group_by(Transaction.account_id, month, is_start)
    ):
        of_account = moved[str(account_id)]
        of_account[m] = of_account.get(m, 0) + int(amount)
        if starting and str(account_id) not in again:
            started[str(account_id)] = int(amount)

    # When each account is first known, and what it held then.
    first_of: dict[str, tuple[date, int]] = {}
    for a in accounts:
        if history := printed.get(a.id):
            first = history[0]
            first_of[a.id] = (clock.month_of(first.at), first.balance - first.amount)
        else:
            first_of[a.id] = (clock.month_of(_began(a)), started.get(a.id, 0))
    first_month = min(m for m, _ in first_of.values())

    held: list[Worth] = []
    for m in span(first_month, None):
        now = Worth(m)
        for a in accounts:
            if m < first_of[a.id][0]:
                continue
            if m < clock.month_of(_began(a)):
                last = [p for p in printed[a.id] if clock.month_of(p.at) <= m][-1]
                now.balances[a.id] = last.balance
            else:
                since = earlier if m < clock.month_of(a.starts_at) else moved
                now.balances[a.id] = sum(v for k, v in since[a.id].items() if k <= m)
        if held and held[-1].balances:
            new = sum(held_then for first, held_then in first_of.values() if first == m)
            now.change = now.total - held[-1].total - new
        held.append(now)

    wanted = set(span(first_month, count))
    return [w for w in held if w.month in wanted], first_month
