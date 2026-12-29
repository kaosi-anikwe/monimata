# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""
Auto-assign: six ways to assign a whole month at once.

The app shows what each would do before the user chooses, so the preview and
the change itself both come from ``proposed``.

Two rules cover all of them. Those that assign only ever add: a category that
already has the amount keeps what it has, so savings aren't emptied because
nothing was spent on them last month. Reduce overfunding is the only one that
takes money back.

Underfunded stops when Ready to Assign is empty. The ones that repeat earlier
months don't, as with assigning by hand: the user sees what would be left first.
"""

from __future__ import annotations

from collections import defaultdict
from datetime import date
from math import ceil

from dateutil.relativedelta import relativedelta
from sqlalchemy.orm import Session

from app.core.money import round_up
from app.models.category import Category, CategoryGroup
from app.schemas.budget import AutoAssignStrategy
from app.services.budget_engine import CategoryMonth, Ledger
from app.services.budget_logic import Need
from app.services.needs import Needs

AVERAGE_MONTHS = 12


def categories_shown(db: Session, plan_id: str) -> list[Category]:
    """The categories the Plan shows, in its order."""
    return (
        db.query(Category)
        .join(CategoryGroup, Category.group_id == CategoryGroup.id)
        .filter(
            Category.plan_id == plan_id,
            Category.is_hidden.is_(False),
            CategoryGroup.is_hidden.is_(False),
        )
        .order_by(CategoryGroup.sort_order, Category.sort_order)
        .all()
    )


def underfunded(categories: list[Category], needs: Needs) -> list[tuple[Category, Need]]:
    """Those that need money, in the same order."""
    found = [(cat, needs.of(str(cat.id))) for cat in categories]
    return [(cat, need) for cat, need in found if need.total > 0]


def _spent(figures: CategoryMonth) -> int:
    """Spending is the negative of Activity; more in than out isn't spending."""
    return max(0, -figures.activity)


class AutoAssign:
    """What each way would do in a month. Built once per request."""

    def __init__(self, categories: list[Category], ledger: Ledger, needs: Needs, today: date):
        self._categories = categories
        self._ids = [str(cat.id) for cat in categories]
        self._ledger = ledger
        self._needs = needs
        self._month = needs.month
        self._last = self._month - relativedelta(months=1)
        # The month that isn't over yet would pull an average down.
        self._averaged_before = min(self._month, today.replace(day=1))

    def proposed(self, strategy: AutoAssignStrategy) -> dict[str, int]:
        """What it adds to each category's Assigned, or takes from it."""
        if strategy == AutoAssignStrategy.underfunded:
            return self._fill()
        if strategy == AutoAssignStrategy.reduce_overfunding:
            return {cid: -extra for cid in self._ids if (extra := self._needs.extra(cid)) > 0}
        changes = {}
        for cid in self._ids:
            assigned = self._ledger.category(cid, self._month).assigned
            short = self._as_before(strategy, cid) - assigned
            if short > 0:
                changes[cid] = short
        return changes

    def _as_before(self, strategy: AutoAssignStrategy, cid: str) -> int:
        """The amount earlier months point to."""
        last = self._ledger.category(cid, self._last)
        if strategy == AutoAssignStrategy.assigned_last_month:
            return last.assigned
        if strategy == AutoAssignStrategy.spent_last_month:
            return _spent(last)
        months = self._months_in_use(cid)
        if not months:
            return 0
        if strategy == AutoAssignStrategy.avg_assigned:
            total = sum(figures.assigned for figures in months)
        else:
            total = sum(_spent(figures) for figures in months)
        return round_up(ceil(total / len(months)), self._needs.currency)

    def _months_in_use(self, cid: str) -> list[CategoryMonth]:
        """Up to a year of whole months, from the first one the category was
        used in. Later months without anything count, so a yearly bill comes
        to a twelfth of itself and not all of it."""
        first = self._ledger.first_month(cid)
        if first is None:
            return []
        start = max(first, self._averaged_before - relativedelta(months=AVERAGE_MONTHS))
        months = []
        while start < self._averaged_before:
            months.append(self._ledger.category(cid, start))
            start += relativedelta(months=1)
        return months

    def _fill(self) -> dict[str, int]:
        left = max(0, self._ledger.ready_to_assign(self._month))
        # Sorting keeps the Plan's order between those needed at the same time.
        steps = sorted(
            (
                (rank, str(cat.id), amount)
                for cat, need in underfunded(self._categories, self._needs)
                for rank, amount in need.steps
            ),
            key=lambda step: step[0],
        )
        given: dict[str, int] = defaultdict(int)
        for _, cid, amount in steps:
            part = min(amount, left)
            if part > 0:
                given[cid] += part
                left -= part
        return dict(given)
