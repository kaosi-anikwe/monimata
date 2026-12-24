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

"""
Budget business logic: month helpers, target funding (required_this_month)
and default category seeding. The figures themselves (Activity, Available,
Ready to Assign) come from ``app.services.budget_engine``.

All money values are in minor units.
"""

from __future__ import annotations

import logging
from calendar import monthrange
from dataclasses import dataclass
from datetime import date
from math import ceil
from typing import TYPE_CHECKING

from sqlalchemy.orm import Session

from app.core.currencies import DEFAULT_CURRENCY
from app.core.money import round_up
from app.models.category import Category, CategoryGroup
from app.services.categorization.kinds import CategoryKind as Kind

if TYPE_CHECKING:
    from app.services.budget_engine import CategoryMonth

logger = logging.getLogger(__name__)

# ── Month helpers ─────────────────────────────────────────────────────────────


def str_to_month_date(month: str) -> date:
    """Convert 'YYYY-MM' to a date object normalised to the 1st of the month."""
    y, m = int(month[:4]), int(month[5:7])
    return date(y, m, 1)


# ── required_this_month ───────────────────────────────────────────────────────


def required_this_month(
    target, bm: CategoryMonth | None, today: date, currency: str = DEFAULT_CURRENCY
) -> int | None:
    """
    Return the amount (milliunits) that should be assigned this month to meet
    the target. Returns None if the target is unknown or inapplicable. A share
    of a sinking fund rounds up to the currency's smallest coin.

    Implements three behavior models (spec §7.1):
      set_aside — fund fresh each period, ignoring carried-over rollover
                  underfunded = max(0, amount - assigned_t)
      refill    — top up counting both carry-forward and current assignment
                  underfunded = max(0, amount - carried_over_t - assigned_t)
      balance   — maintain live available balance at or above target
                  underfunded = max(0, amount - available_t)

    For weekly frequency the target_amount is first scaled by the exact number
    of occurrences of target.day_of_week in the active month (spec §7.2).
    For yearly/custom sinking funds, the behavior-aware underfunded amount is
    spread evenly over the months remaining until target_date.
    """
    if target is None:
        return None

    freq: str = target.frequency
    behavior: str = target.behavior
    amount: int = target.target_amount

    # The three figures the formulas need
    assigned_t: int = bm.assigned if bm is not None else 0
    carried_over_t: int = bm.carried_over if bm is not None else 0
    available_t: int = bm.available if bm is not None else 0

    def _needed(scaled_amount: int) -> int:
        """Behavior-aware underfunded amount for a given (possibly scaled) target."""
        if behavior == "set_aside":
            return max(0, scaled_amount - assigned_t)
        if behavior == "refill":
            return max(0, scaled_amount - carried_over_t - assigned_t)
        # balance
        return max(0, scaled_amount - available_t)

    if freq == "monthly":
        return _needed(amount)

    if freq == "weekly":
        # Scale target_amount by the exact number of occurrences of day_of_week
        # in the active month (spec §7.2).
        dow: int = target.day_of_week if target.day_of_week is not None else today.weekday()
        _, days_in_month = monthrange(today.year, today.month)
        count = sum(
            1
            for d in range(1, days_in_month + 1)
            if date(today.year, today.month, d).weekday() == dow
        )
        return _needed(amount * count)

    if freq in ("yearly", "custom"):
        total_needed = _needed(amount)
        if total_needed <= 0:
            return 0

        if behavior == "balance":
            # Live cushion — no sinking-fund spread; just top up now
            return total_needed

        # set_aside / refill: sinking fund spread over remaining months
        target_dt = target.target_date
        if not target_dt:
            if freq == "custom":
                return None  # no date → spread is undefined
            target_dt = date(today.year, 12, 31)  # yearly fallback: end of year

        if target_dt <= today:
            return total_needed  # past due — assign the full shortfall now

        months_left = (target_dt.year - today.year) * 12 + (target_dt.month - today.month) + 1
        return round_up(ceil(total_needed / max(1, months_left)), currency)

    return None


def target_ask(target, carried_over: int, today: date, currency: str = DEFAULT_CURRENCY) -> int:
    """What a target asks for in a month before anything is assigned to it:
    its need with nothing assigned and nothing spent. "Monthly targets" on
    Edit plan adds these up, and a category is overfunded when its
    Assigned is more than this.
    """
    from app.services.budget_engine import CategoryMonth

    empty = CategoryMonth("", today.replace(day=1), carried_over, 0, 0)
    return required_this_month(target, empty, today, currency) or 0


def monthly_equivalent(target, today: date, currency: str = DEFAULT_CURRENCY) -> int:
    """A target's cost spread over a month, whatever its frequency: what it
    adds to "Cost to be me"."""
    amount: int = target.target_amount
    if target.frequency == "monthly":
        return amount
    if target.frequency == "weekly":
        return round_up(ceil(amount * 52 / 12), currency)
    if target.frequency == "yearly":
        return round_up(ceil(amount / 12), currency)
    # A one-off goal by a date: this month's share of it.
    return target_ask(target, 0, today, currency)


@dataclass(frozen=True)
class Progress:
    """
    A category's month split into the parts its progress bar and ring draw,
    in minor units, none below zero:

    - ``spent``: spending covered by the month's funding,
    - ``available``: funding not yet spent,
    - ``needed``: what the target still needs this month,
    - ``overspent``: how far Available is below zero.

    The funding is what the target's behaviour counts: assigned for
    set_aside, carried over + assigned for refill, Available for balance (so
    its spending has already come out). Without a target, or when this
    month's need is undefined, it is carried over + assigned.
    """

    spent: int
    available: int
    needed: int
    overspent: int


def category_progress(target, bm: CategoryMonth, required: int | None) -> Progress:
    spending = max(0, -bm.activity)
    has_target = target is not None and required is not None
    behavior = target.behavior if has_target else None
    if behavior == "set_aside":
        funded = bm.assigned
    elif behavior == "balance":
        funded = bm.available
    else:  # refill, or no target
        funded = bm.carried_over + bm.assigned
    funded = max(0, funded)
    spent = 0 if behavior == "balance" else min(spending, funded)
    return Progress(
        spent=spent,
        available=funded - spent,
        needed=max(0, required or 0) if has_target else 0,
        overspent=max(0, -bm.available),
    )


# ── Default category seeding ──────────────────────────────────────────────────

# Standard category groups and categories seeded into every new plan.
# Keep category names concise and recognizable for Nigerians.
# A category to create: (emoji, name, kind).
SeedCategory = tuple[str, str, Kind | None]

# A plan made without the questionnaire starts with these: (emoji, name, kind).
DEFAULT_CATEGORIES: list[tuple[str, list[SeedCategory]]] = [
    (
        "Monthly Bills",
        [
            ("🏠", "Rent / Housing", Kind.rent),
            ("💡", "Electricity", Kind.electricity),
            ("📶", "Internet", None),
            ("🏦", "Bank charges", Kind.bank_charges),
            ("💧", "Water", Kind.utilities),
            ("🛡️", "Insurance", None),
        ],
    ),
    (
        "Everyday Expenses",
        [
            ("🛒", "Food & Groceries", Kind.groceries),
            ("🚌", "Transport", Kind.transport),
            ("📱", "Airtime & Data", Kind.internet),
            ("⛽", "Fuel", Kind.fuel),
        ],
    ),
    (
        "Financial Goals",
        [
            ("🐷", "Savings", None),
            ("🛟", "Emergency Fund", Kind.emergency_fund),
            ("📈", "Investments", Kind.investments),
            ("💳", "Loan Repayment", Kind.personal_loan),
        ],
    ),
    (
        "Personal",
        [
            ("💊", "Health & Pharmacy", Kind.health),
            ("👕", "Clothing", Kind.fashion),
            ("🎬", "Entertainment", None),
            ("📺", "Subscriptions", Kind.streaming),
            ("🛍️", "Shopping", Kind.shopping),
        ],
    ),
    (
        "Family & Giving",
        [
            ("🎒", "School Fees", Kind.school_fees),
            ("👪", "Family Support", Kind.family_support),
            ("🙏", "Giving / Offerings", None),
        ],
    ),
    (
        "Irregular Expenses",
        [
            ("🔧", "Car Maintenance", Kind.car_maintenance),
            ("🔨", "Home Repairs", None),
            ("✈️", "Travel", Kind.travel),
            ("🧾", "Taxes", None),
        ],
    ),
]


def seed_categories(
    db: Session, plan_id: str, groups: list[tuple[str, list[SeedCategory]]]
) -> None:
    """Create category groups and their categories in a plan, in the order given.

    Flushes but does not commit; the caller owns the transaction.
    """
    for group_order, (group_name, categories) in enumerate(groups):
        group = CategoryGroup(plan_id=plan_id, name=group_name, sort_order=group_order)
        db.add(group)
        db.flush()  # get group.id

        for cat_order, (emoji, cat_name, kind) in enumerate(categories):
            db.add(
                Category(
                    plan_id=plan_id,
                    group_id=str(group.id),
                    name=cat_name,
                    emoji=emoji,
                    kind=kind,
                    sort_order=cat_order,
                )
            )
    db.flush()


def seed_default_categories(db: Session, plan_id: str) -> None:
    """Create the standard category groups and categories in a new plan.

    Flushes but does not commit; the caller owns the transaction.
    """
    seed_categories(db, plan_id, DEFAULT_CATEGORIES)
    logger.info("Seeded default categories for plan %s", plan_id)
