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


"""What was spent and what came in, as every Report counts it.

Reports cover every Transaction, history from before an account started
included (ADR 0008). They leave out what isn't money earned or spent: a
Transfer's halves, starting balances, and the adjustments MoniMata records.

- **Income** is money in without a Category.
- **Spending** is everything with a Category, plus money out without one. A
  split Transaction counts under each of its lines' Categories. Money in with
  a Category is a Refund, so it takes away from what that Category spent, which
  can leave a month below zero.

All amounts are integer minor units, spending as a positive number.
"""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass, field
from datetime import date, datetime

from dateutil.relativedelta import relativedelta
from sqlalchemy import ColumnElement, and_, case, func, or_, select, union_all
from sqlalchemy.orm import Query, Session, joinedload
from sqlalchemy.sql.selectable import Subquery

from app.core import clock
from app.core.clock import sql_month
from app.models.category import Category
from app.models.transaction import (
    STARTING_BALANCE,
    Transaction,
    TransactionSource,
    TransactionSplit,
)

# A chart has room for this many months, so it never shows fewer.
FEWEST_MONTHS = 6
# Merchants listed for a month. The rest are counted together.
MOST_MERCHANTS = 30


@dataclass(frozen=True)
class Scope:
    """Which Transactions a Report is about: all of the Plan's by default."""

    plan_id: str
    account_ids: tuple[str, ...] = ()
    category_ids: tuple[str, ...] = ()
    # Money out without a Category, alongside any ``category_ids``.
    uncategorised: bool = False
    merchant: str | None = None

    def in_plan(self) -> ColumnElement[bool]:
        """SQL: the Plan's Transactions a Report counts, in these accounts."""
        rule = and_(
            Transaction.plan_id == self.plan_id,
            Transaction.transfer_id.is_(None),
            Transaction.source != TransactionSource.system,
            Transaction.narration != STARTING_BALANCE,
        )
        if self.account_ids:
            rule = and_(rule, Transaction.account_id.in_(self.account_ids))
        return rule


@dataclass
class Row:
    """What one Category or Merchant took of a period."""

    category_id: str | None
    merchant: str | None
    spent: int
    transactions: int


@dataclass
class Period:
    """A month, or all of them together (``month`` None)."""

    month: date | None
    spent: int = 0
    rows: list[Row] = field(default_factory=list)


# ── Months ──────────────────────────────────────────────────────────────────


@dataclass(frozen=True)
class Months:
    """The months a Report shows, oldest first, up to this one."""

    shown: list[date]
    # The month of the first Transaction. Nothing is known before it.
    first: date | None

    def known(self, month: date) -> bool:
        """Whether all of a month is known: it's over, and the Plan had
        Transactions before it began."""
        return self.first is not None and self.first < month < clock.current_month()

    def average(self, totals: dict[date, int]) -> int | None:
        """What a month comes to. None until two are known in full."""
        known = [totals.get(m, 0) for m in self.shown if self.known(m)]
        return round(sum(known) / len(known)) if len(known) > 1 else None


def months_of(db: Session, scope: Scope, count: int | None) -> Months:
    """The last ``count`` months, or all of them when None. Months from before
    the first Transaction are only there to make up ``FEWEST_MONTHS``."""
    earliest: datetime | None = (
        db.query(func.min(Transaction.date)).filter(scope.in_plan()).scalar()
    )
    this = clock.current_month()
    first = clock.month_of(earliest) if earliest else None
    start = min(first or this, this)
    if count is not None:
        start = max(start, this - relativedelta(months=count - 1))
    start = min(start, this - relativedelta(months=FEWEST_MONTHS - 1))
    shown = [start]
    while shown[-1] < this:
        shown.append(shown[-1] + relativedelta(months=1))
    return Months(shown, first)


# ── Spending ────────────────────────────────────────────────────────────────


def _is_spending() -> ColumnElement[bool]:
    """SQL: whether an unsplit Transaction is spending."""
    return and_(
        Transaction.is_split.is_(False),
        or_(Transaction.category_id.is_not(None), Transaction.type == "debit"),
    )


def _spending_lines(scope: Scope) -> Subquery:
    """SQL: every line of spending: an unsplit Transaction, or a split's line."""
    signed_line = case(
        (Transaction.type == "debit", TransactionSplit.amount),
        else_=-TransactionSplit.amount,
    )
    whole = select(
        Transaction.id.label("id"),
        Transaction.date.label("date"),
        Transaction.merchant.label("merchant"),
        Transaction.category_id.label("category_id"),
        (-Transaction.amount).label("spent"),
    ).where(scope.in_plan(), _is_spending())
    split = (
        select(
            Transaction.id,
            Transaction.date,
            Transaction.merchant,
            TransactionSplit.category_id,
            signed_line,
        )
        .join(TransactionSplit, TransactionSplit.transaction_id == Transaction.id)
        .where(scope.in_plan(), Transaction.is_split.is_(True))
    )
    lines = union_all(whole, split).subquery("spending")
    wanted = []
    if scope.category_ids:
        wanted.append(lines.c.category_id.in_(scope.category_ids))
    if scope.uncategorised:
        wanted.append(lines.c.category_id.is_(None))
    rules = [or_(*wanted)] if wanted else []
    if scope.merchant is not None:
        rules.append(lines.c.merchant == scope.merchant)
    return select(lines).where(*rules).subquery("lines") if rules else lines


def spent_between(db: Session, scope: Scope, start: datetime, end: datetime) -> int:
    lines = _spending_lines(scope)
    return int(
        db.query(func.coalesce(func.sum(lines.c.spent), 0))
        .filter(lines.c.date >= start, lines.c.date < end)
        .scalar()
    )


def spending(db: Session, scope: Scope, months: Months, by_merchant: bool = False) -> list[Period]:
    """Every month's spending by Category or Merchant, most first, then the
    same for all of them together."""
    lines = _spending_lines(scope)
    key = lines.c.merchant if by_merchant else lines.c.category_id
    month = sql_month(lines.c.date)
    periods = {m: Period(m) for m in months.shown}
    whole = Period(None)
    of_whole: dict[str | None, Row] = {}
    for m, k, spent, count in (
        db.query(month, key, func.sum(lines.c.spent), func.count(lines.c.id.distinct()))
        .filter(
            lines.c.date >= clock.day_start(months.shown[0]),
            lines.c.date < clock.month_bounds(months.shown[-1])[1],
        )
        .group_by(month, key)
        .all()
    ):
        name = str(k) if k is not None else None
        category_id, merchant = (None, name) if by_merchant else (name, None)
        row = Row(category_id, merchant, int(spent), int(count))
        periods[m].rows.append(row)
        periods[m].spent += row.spent
        whole.spent += row.spent
        total = of_whole.setdefault(name, Row(category_id, merchant, 0, 0))
        total.spent += row.spent
        total.transactions += row.transactions
    whole.rows = list(of_whole.values())
    every = [*periods.values(), whole]
    for period in every:
        period.rows.sort(key=lambda r: (-r.spent, r.merchant or r.category_id or ""))
    return every


def spending_transactions(db: Session, scope: Scope, first: date, last: date) -> Query[Transaction]:
    """The Transactions behind a Report's spending, from the month of ``first``
    to the month of ``last``, newest first."""
    lines = _spending_lines(scope)
    ids = select(lines.c.id).where(
        lines.c.date >= clock.month_bounds(first)[0], lines.c.date < clock.month_bounds(last)[1]
    )
    return (
        db.query(Transaction)
        .filter(Transaction.id.in_(ids))
        .order_by(Transaction.date.desc(), Transaction.created_at.desc())
    )


# ── Income ──────────────────────────────────────────────────────────────────


def income_between(db: Session, scope: Scope, start: datetime, end: datetime) -> int:
    return int(
        db.query(func.coalesce(func.sum(Transaction.amount), 0))
        .filter(
            scope.in_plan(),
            Transaction.is_split.is_(False),
            Transaction.category_id.is_(None),
            Transaction.type == "credit",
            Transaction.date >= start,
            Transaction.date < end,
        )
        .scalar()
    )


# ── Names ───────────────────────────────────────────────────────────────────


@dataclass(frozen=True)
class Name:
    name: str
    emoji: str | None


def category_names(db: Session, plan_id: str) -> dict[str, Name]:
    return {
        str(i): Name(name, emoji)
        for i, name, emoji in db.query(Category.id, Category.name, Category.emoji).filter(
            Category.plan_id == plan_id
        )
    }


def merchant_names(db: Session, scope: Scope, merchants: Iterable[str]) -> dict[str, Name]:
    """What the latest spending with each Merchant shows, with its Category's
    emoji. Money from them can read otherwise ("Transfer from …")."""
    wanted = set(merchants)
    if not wanted:
        return {}
    latest = (
        db.query(Transaction)
        .options(joinedload(Transaction.account), joinedload(Transaction.category))
        .filter(
            scope.in_plan(),
            Transaction.merchant.in_(wanted),
            or_(Transaction.is_split.is_(True), _is_spending()),
        )
        .distinct(Transaction.merchant)
        .order_by(Transaction.merchant, Transaction.date.desc())
    )
    return {
        tx.merchant: Name(tx.display_name, tx.category.emoji if tx.category else None)
        for tx in latest
        if tx.merchant
    }


# ── This month against the last ─────────────────────────────────────────────


@dataclass(frozen=True)
class SoFar:
    """Income and spending up to a day of a month, that day included."""

    until: date
    income: int
    spent: int


def _so_far(db: Session, scope: Scope, until: date) -> SoFar:
    start = clock.day_start(until.replace(day=1))
    end = clock.day_bounds(until)[1]
    return SoFar(until, income_between(db, scope, start, end), spent_between(db, scope, start, end))


def this_month(db: Session, scope: Scope, months: Months) -> tuple[SoFar, SoFar | None]:
    """This month so far, and last month up to the same day. The second is
    None when last month isn't known in full: half a month would make this one
    look dear."""
    today = clock.today()
    # A shorter month ends first: 31 March is compared with all of February.
    then = today - relativedelta(months=1)
    before = _so_far(db, scope, then) if months.known(then.replace(day=1)) else None
    return _so_far(db, scope, today), before
