# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""
Budget business logic: month helpers, what a category needs in a month
(``need``) and default category seeding. The figures themselves (Activity, Available,
Ready to Assign) come from ``app.services.budget_engine``.

All money values are in minor units.
"""

from __future__ import annotations

import logging
from calendar import monthrange
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import date
from enum import IntEnum
from math import ceil
from typing import TYPE_CHECKING

from dateutil.relativedelta import relativedelta
from sqlalchemy.orm import Session

from app.core import clock
from app.core.currencies import DEFAULT_CURRENCY
from app.core.money import round_up
from app.models.category import Category, CategoryGroup
from app.services.categorization.kinds import CategoryKind as Kind

if TYPE_CHECKING:
    from app.services.budget_engine import CategoryMonth

logger = logging.getLogger(__name__)

SUNDAY = 6

# ── Month helpers ─────────────────────────────────────────────────────────────


def str_to_month_date(month: str) -> date:
    """Convert 'YYYY-MM' to a date object normalised to the 1st of the month."""
    y, m = int(month[:4]), int(month[5:7])
    return date(y, m, 1)


# ── What a category needs in a month ──────────────────────────────────────────


class Urgency(IntEnum):
    """What Ready to Assign goes to first."""

    overspent = 0
    this_month = 1
    month_end = 2
    later = 3


# How urgent money is, then the day it's needed by.
Rank = tuple[Urgency, date]


def due_in(target, month: date) -> date | None:
    """The date a yearly target or one by a date is saving for in ``month``.
    A yearly one whose month has passed is saving for next year's. None for one
    by a date that has no date.
    """
    due: date | None = target.target_date
    if target.frequency != "yearly":
        return due
    due = due or date(month.year, 12, 31)
    years = month.year - due.year + (due.month < month.month)
    return due + relativedelta(years=max(0, years))


def saving_since(target, due: date) -> date:
    """The first month that counts towards ``due`` for a target that sets
    another amount aside: the twelve months up to it for a yearly one, and
    since the target was made for one by a date, or one due later than that.
    """
    since = due.replace(day=1) - relativedelta(months=11)
    made = clock.month_of(target.created_at)
    if target.frequency == "yearly":
        return min(since, made) if due == target.target_date else since
    return made


def _target_steps(
    target, bm: CategoryMonth, currency: str, saved: int
) -> list[tuple[Rank, int]] | None:
    """What a target needs assigned by each time it's due in the month, adding
    up. None when that can't be worked out, or its date has passed."""
    month = bm.month
    last_day = monthrange(month.year, month.month)[1]
    behavior: str = target.behavior
    amount: int = target.target_amount
    # What counts towards it: this month's Assigned for set_aside, with what
    # was carried over for refill, and what's Available for balance.
    funded = {
        "set_aside": bm.assigned,
        "refill": bm.carried_over + bm.assigned,
    }.get(behavior, bm.available)

    if target.frequency == "monthly":
        day = target.day_of_month
        if not day:
            return [((Urgency.month_end, month), amount - funded)]
        due = month.replace(day=min(day, last_day))
        return [((Urgency.this_month, due), amount - funded)]

    if target.frequency == "weekly":
        # Once for each of its days in the month. One saved without a day is
        # needed by the end of the week, Sunday.
        weekday = target.day_of_week if target.day_of_week is not None else SUNDAY
        days = [
            day
            for n in range(1, last_day + 1)
            if (day := month.replace(day=n)).weekday() == weekday
        ]
        return [
            ((Urgency.this_month, day), amount * times - funded)
            for times, day in enumerate(days, start=1)
        ]

    if target.frequency in ("yearly", "custom"):
        due_date = due_in(target, month)
        if due_date is None:
            # A cushion to keep needs no date; the rest can't be spread.
            return [((Urgency.later, date.max), amount - funded)] if behavior == "balance" else None
        months = (due_date.year - month.year) * 12 + due_date.month - month.month + 1
        rank = (Urgency.later if months > 1 else Urgency.this_month, due_date)
        if behavior == "balance":
            return [(rank, amount - funded)]
        if months < 1:
            # One by a date is over once its month is: what it saved for is paid.
            return None
        # What's left to save, spread over the months up to its date.
        before = saved if behavior == "set_aside" else bm.carried_over
        share = round_up(ceil(max(0, amount - before) / months), currency)
        return [(rank, share - bm.assigned)]

    return None


@dataclass(frozen=True)
class Need:
    """What a category still needs assigned in a month, and in which order."""

    # Each part of it, most urgent first, in minor units above zero.
    steps: tuple[tuple[Rank, int], ...]
    # Whether its target asks for an amount this month, even one it has.
    has_target: bool

    @property
    def total(self) -> int:
        return sum(amount for _, amount in self.steps)


def need(
    target,
    bm: CategoryMonth,
    currency: str = DEFAULT_CURRENCY,
    *,
    repeats: Iterable[tuple[date, int]] = (),
    saved: int = 0,
) -> Need:
    """
    The least a category needs assigned so that its target has what it asks,
    it isn't overspent, and it can pay for the ``repeats`` still to come this
    month (the day and amount of each). The money for a target is there to pay
    its repeats with, so they aren't added together.

    ``saved`` is what earlier months assigned towards a target that sets
    another amount aside by a date (``saving_since``).
    """
    target_steps = _target_steps(target, bm, currency, saved) if target is not None else None
    # By each point, how much must have been assigned in all.
    points = list(target_steps or [])
    owed = -bm.available
    for day, amount in sorted(repeats):
        owed += amount
        points.append(((Urgency.this_month, day), owed))
    if bm.available < 0:
        # Whatever else it needs comes with covering it.
        most = max([owed, *(amount for _, amount in points)])
        points = [((Urgency.overspent, bm.month), most)]

    steps: list[tuple[Rank, int]] = []
    reached = 0
    for rank, amount in sorted(points):
        if amount > reached:
            steps.append((rank, amount - reached))
            reached = amount
    return Need(tuple(steps), has_target=target_steps is not None)


def target_ask(
    target, carried_over: int, month: date, currency: str = DEFAULT_CURRENCY, saved: int = 0
) -> int:
    """What a target asks for in a month before anything is assigned to it or
    spent. "Monthly targets" on Edit plan adds these up."""
    from app.services.budget_engine import CategoryMonth

    empty = CategoryMonth("", month.replace(day=1), carried_over, 0, 0)
    return need(target, empty, currency, saved=saved).total


def monthly_equivalent(
    target, carried_over: int, month: date, currency: str = DEFAULT_CURRENCY, saved: int = 0
) -> int:
    """A target's cost spread over a month, whatever its frequency: what it
    adds to "Cost to be me". One by a date counts what's saved for it already,
    or it would cost more every month."""
    amount: int = target.target_amount
    if target.frequency == "monthly":
        return amount
    if target.frequency == "weekly":
        return round_up(ceil(amount * 52 / 12), currency)
    if target.frequency == "yearly":
        return round_up(ceil(amount / 12), currency)
    # A one-off goal by a date: this month's share of it.
    return target_ask(target, carried_over, month, currency, saved)


@dataclass(frozen=True)
class Progress:
    """
    A category's month split into the parts its progress bar and ring draw,
    in minor units, none below zero:

    - ``spent``: spending covered by the month's funding,
    - ``available``: funding not yet spent,
    - ``needed``: what it still needs this month, besides being covered,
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
        needed=max(0, (required or 0) - max(0, -bm.available)),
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
