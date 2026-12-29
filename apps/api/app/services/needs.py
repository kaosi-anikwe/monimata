# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""What every category of a plan needs in a month.

The Plan shows it and auto-assign fills it, both from here, so they always
agree. The rules are in ``app.services.budget_logic.need``.
"""

from __future__ import annotations

from dataclasses import replace
from datetime import date

from sqlalchemy.orm import Session

from app.models.category import Category
from app.models.category_snooze import CategorySnooze
from app.models.target import CategoryTarget
from app.services import recurring
from app.services.budget_engine import Ledger
from app.services.budget_logic import (
    Need,
    due_in,
    monthly_equivalent,
    need,
    saving_since,
    target_ask,
)


class Needs:
    """Loaded once per request, like the ``Ledger`` it reads."""

    def __init__(self, db: Session, plan_id: str, month: date, currency: str, ledger: Ledger):
        self.month = month.replace(day=1)
        self.currency = currency
        self.ledger = ledger
        self.targets: dict[str, CategoryTarget] = {
            str(target.category_id): target
            for target in db.query(CategoryTarget)
            .join(Category, CategoryTarget.category_id == Category.id)
            .filter(Category.plan_id == plan_id)
        }
        self._snoozed = {
            str(row.category_id)
            for row in db.query(CategorySnooze.category_id).filter(
                CategorySnooze.plan_id == plan_id, CategorySnooze.month == self.month
            )
        }
        self._repeats = recurring.coming_up(db, plan_id, self.month)

    def snoozed(self, category_id: str) -> bool:
        return category_id in self._snoozed and category_id in self.targets

    def _asks(self, category_id: str) -> tuple[CategoryTarget | None, list[tuple[date, int]]]:
        """Its target and what repeats. A snoozed category asks for neither:
        only being overspent still counts."""
        if self.snoozed(category_id):
            return None, []
        return self.targets.get(category_id), self._repeats.get(category_id, [])

    def _saved(self, category_id: str) -> int:
        """What earlier months assigned towards a target that sets another
        amount aside by a date."""
        target = self.targets.get(category_id)
        if target is None or target.behavior != "set_aside":
            return 0
        due = due_in(target, self.month) if target.frequency in ("yearly", "custom") else None
        if due is None:
            return 0
        return self.ledger.assigned_between(category_id, saving_since(target, due), self.month)

    def of(self, category_id: str) -> Need:
        """What it still needs."""
        return self._need(category_id, assigned=None)

    def _need(self, category_id: str, assigned: int | None) -> Need:
        target, repeats = self._asks(category_id)
        figures = self.ledger.category(category_id, self.month)
        if assigned is not None:
            figures = replace(figures, assigned=assigned)
        return need(target, figures, self.currency, repeats=repeats, saved=self._saved(category_id))

    def repeats_due(self, category_id: str) -> int:
        """What its repeats still have to spend this month."""
        return sum(amount for _, amount in self._repeats.get(category_id, []))

    def extra(self, category_id: str) -> int:
        """What a target has assigned beyond what the whole month needs: its
        target, its spending and its repeats."""
        if category_id not in self.targets or self.snoozed(category_id):
            return 0
        whole = self._need(category_id, assigned=0)
        assigned = self.ledger.category(category_id, self.month).assigned
        return max(0, assigned - whole.total) if whole.has_target else 0

    def overfunded(self, category_id: str) -> bool:
        return self.extra(category_id) > 0

    def cost_per_month(self, category_id: str) -> int | None:
        """What its target costs spread over a month, snoozed or not. None
        without one."""
        target = self.targets.get(category_id)
        if target is None:
            return None
        carried = self.ledger.category(category_id, self.month).carried_over
        saved = self._saved(category_id)
        return monthly_equivalent(target, carried, self.month, self.currency, saved)

    def target_ask(self, category_id: str) -> int:
        """What its target asks for this month, whatever it has."""
        target, _ = self._asks(category_id)
        if target is None:
            return 0
        carried = self.ledger.category(category_id, self.month).carried_over
        saved = self._saved(category_id)
        return target_ask(target, carried, self.month, self.currency, saved)
