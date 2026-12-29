# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""
The budget engine: every budget figure, calculated when it is read.

Only **Assigned** is stored (``budget_months``). Everything else is derived
from it and from transactions, so no stored figure can drift (ADR 0002):

- **Activity** (category, month): the category's transactions in the month,
  plus split lines that name the category. What came before an
  account started is excluded: it's already in the starting balance.
- **Available** (category, month): ``carried_over + assigned + activity``, where
  ``carried_over`` is ``max(0, Available of the previous month)``. A negative
  Available is cash overspending: it does not carry into the category, it comes
  out of Ready to Assign the following month instead.
- **Ready to Assign** (month M): money received, minus everything assigned in
  any month (future months included), minus cash overspent in months before M.
  "Money received" is every uncategorised, unsplit transaction that counts
  (income, starting balances, reconciliation adjustments) dated up to the end
  of M or of the current month, whichever is later. A Transfer's two halves are
  in it and cancel out. When only one half counts, because the other is from
  before its account started, that half is the difference between what the
  starting balances say and what the user has, so it stays in. A negative figure carries
  forward: it means more was assigned than the user has.

Months are calendar months in Lagos time (``app/core/clock.py``).

All amounts are integer minor units.
"""

from __future__ import annotations

import uuid
from collections import defaultdict
from dataclasses import dataclass
from datetime import date

from sqlalchemy import case, func
from sqlalchemy.orm import Session

from app.core.clock import current_month, sql_month
from app.models.bank_account import BankAccount
from app.models.budget import BudgetMonth
from app.models.transaction import Transaction, TransactionSplit, counts_in_plan


def month_start(d: date) -> date:
    return d.replace(day=1)


def parse_month(month: str) -> date:
    """'YYYY-MM' → the first day of that month."""
    return date(int(month[:4]), int(month[5:7]), 1)


@dataclass(frozen=True)
class CategoryMonth:
    """One category's figures for one month."""

    category_id: str
    month: date
    carried_over: int
    assigned: int
    activity: int

    @property
    def available(self) -> int:
        return self.carried_over + self.assigned + self.activity


class Ledger:
    """A plan's budget, loaded once and queried for any category and month.

    Build one per request with ``Ledger.load(db, plan_id)``. It reflects the
    database at load time: after changing assignments or transactions, flush
    and load a new one.
    """

    def __init__(
        self,
        assigned: dict[str, dict[date, int]],
        activity: dict[str, dict[date, int]],
        inflows: dict[date, int],
        today: date | None = None,
    ) -> None:
        self._assigned = assigned
        self._activity = activity
        self._inflows = inflows
        self._current_month = month_start(today) if today else current_month()
        self._cache: dict[str, list[tuple[date, CategoryMonth]]] = {}

    # ── Loading ─────────────────────────────────────────────────────────────

    @classmethod
    def load(cls, db: Session, plan_id: str, today: date | None = None) -> Ledger:
        assigned: dict[str, dict[date, int]] = defaultdict(dict)
        for cat_id, month, amount in (
            db.query(BudgetMonth.category_id, BudgetMonth.month, BudgetMonth.assigned)
            .filter(BudgetMonth.plan_id == plan_id)
            .all()
        ):
            assigned[str(cat_id)][month] = int(amount)

        # What counts (ADR 0008): transactions since their account started,
        # whatever they came from.
        counted = (
            Transaction.plan_id == plan_id,
            Transaction.account_id == BankAccount.id,
            counts_in_plan(),
        )

        activity: dict[str, dict[date, int]] = defaultdict(lambda: defaultdict(int))
        tx_month = sql_month(Transaction.date)
        for cat_id, month, total in (
            db.query(Transaction.category_id, tx_month, func.sum(Transaction.amount))
            .filter(
                *counted,
                Transaction.category_id.is_not(None),
                Transaction.is_split.is_(False),
            )
            .group_by(Transaction.category_id, tx_month)
            .all()
        ):
            activity[str(cat_id)][month] += int(total)

        # Split lines hold positive amounts; the parent's type gives the sign.
        signed_split = case(
            (Transaction.type == "debit", -TransactionSplit.amount),
            else_=TransactionSplit.amount,
        )
        for cat_id, month, total in (
            db.query(TransactionSplit.category_id, tx_month, func.sum(signed_split))
            .join(Transaction, TransactionSplit.transaction_id == Transaction.id)
            .filter(*counted, Transaction.is_split.is_(True))
            .group_by(TransactionSplit.category_id, tx_month)
            .all()
        ):
            activity[str(cat_id)][month] += int(total)

        inflows: dict[date, int] = {}
        for month, total in (
            db.query(tx_month, func.sum(Transaction.amount))
            .filter(
                *counted,
                Transaction.category_id.is_(None),
                Transaction.is_split.is_(False),
            )
            .group_by(tx_month)
            .all()
        ):
            inflows[month] = int(total)

        return cls(
            {k: dict(v) for k, v in assigned.items()},
            {k: dict(v) for k, v in activity.items()},
            inflows,
            today,
        )

    # ── Queries ─────────────────────────────────────────────────────────────

    def _history(self, category_id: str) -> list[tuple[date, CategoryMonth]]:
        """Every month with data for the category, oldest first, folded.

        Months without data need no entry: their Available equals what was
        carried in, which is never negative, so the carry passes through.
        """
        cached = self._cache.get(category_id)
        if cached is not None:
            return cached
        assigned = self._assigned.get(category_id, {})
        activity = self._activity.get(category_id, {})
        history: list[tuple[date, CategoryMonth]] = []
        carry = 0
        for month in sorted(set(assigned) | set(activity)):
            cm = CategoryMonth(
                category_id=category_id,
                month=month,
                carried_over=carry,
                assigned=assigned.get(month, 0),
                activity=activity.get(month, 0),
            )
            history.append((month, cm))
            carry = max(0, cm.available)
        self._cache[category_id] = history
        return history

    def category(self, category_id: str, month: date) -> CategoryMonth:
        """The category's figures for ``month`` (any day of it)."""
        month = month_start(month)
        carry = 0
        for m, cm in self._history(category_id):
            if m == month:
                return cm
            if m > month:
                break
            carry = max(0, cm.available)
        return CategoryMonth(category_id, month, carry, 0, 0)

    def first_month(self, category_id: str) -> date | None:
        """The first month anything was assigned to it or recorded in it."""
        used = [month for month, amount in self._assigned.get(category_id, {}).items() if amount]
        return min([*used, *self._activity.get(category_id, {})], default=None)

    def assigned_between(self, category_id: str, start: date, before: date) -> int:
        """What was assigned to it from ``start``'s month up to ``before``'s."""
        start, before = month_start(start), month_start(before)
        months = self._assigned.get(category_id, {}).items()
        return sum(amount for month, amount in months if start <= month < before)

    def category_ids(self) -> set[str]:
        """Every category with an assignment or activity in any month."""
        return set(self._assigned) | set(self._activity)

    def has_data(self, category_id: str, month: date) -> bool:
        """Whether the category has an assignment row or activity in ``month``."""
        month = month_start(month)
        return month in self._assigned.get(category_id, {}) or month in self._activity.get(
            category_id, {}
        )

    def overspent_before(self, month: date) -> int:
        """Cash overspent across all categories in months before ``month``."""
        month = month_start(month)
        total = 0
        for category_id in self.category_ids():
            for m, cm in self._history(category_id):
                if m >= month:
                    break
                if cm.available < 0:
                    total -= cm.available
        return total

    def ready_to_assign(self, month: date) -> int:
        month = month_start(month)
        horizon = max(month, self._current_month)
        received = sum(v for m, v in self._inflows.items() if m <= horizon)
        assigned = sum(v for months in self._assigned.values() for v in months.values())
        return received - assigned - self.overspent_before(month)


# ── Writing assignments ─────────────────────────────────────────────────────


def assignment_row(db: Session, plan_id: str, category_id: str, month: date) -> BudgetMonth:
    """Fetch or create the row that stores a category's Assigned for a month."""
    month = month_start(month)
    row = (
        db.query(BudgetMonth)
        .filter(
            BudgetMonth.plan_id == plan_id,
            BudgetMonth.category_id == category_id,
            BudgetMonth.month == month,
        )
        .first()
    )
    if row is None:
        row = BudgetMonth(
            id=str(uuid.uuid4()),
            plan_id=plan_id,
            category_id=category_id,
            month=month,
            assigned=0,
        )
        db.add(row)
        # The session doesn't flush before queries, so without this a second
        # lookup in the same request would make a second row.
        db.flush()
    return row
