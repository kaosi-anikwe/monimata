# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

from __future__ import annotations

from datetime import date, datetime
from enum import StrEnum
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field, field_validator


class AutoAssignStrategy(StrEnum):
    underfunded = "underfunded"
    assigned_last_month = "assigned_last_month"
    spent_last_month = "spent_last_month"
    avg_assigned = "avg_assigned"
    avg_spent = "avg_spent"
    reduce_overfunding = "reduce_overfunding"


class CategoryProgress(BaseModel):
    """The parts a category's progress bar and ring draw, in minor units:
    spending covered by this month's funding, funding not yet spent, what the
    target still needs, and how far Available is below zero."""

    spent: int
    available: int
    needed: int
    overspent: int


class BudgetCategoryResponse(BaseModel):
    id: UUID
    name: str
    emoji: str | None
    sort_order: int
    is_hidden: bool
    carried_over: int  # minor units: last month's Available, if positive
    assigned: int  # minor units
    activity: int  # minor units: negative for net spending
    available: int  # minor units: carried_over + assigned + activity
    # What it still needs assigned this month, for its target, what repeats and
    # being overspent. None when nothing asks for any.
    required_this_month: int | None  # minor units
    progress: CategoryProgress
    target_amount: int | None  # minor units — None when no target set
    target_frequency: str | None  # "weekly" | "monthly" | "yearly" | "custom" | None
    target_behavior: str | None  # "set_aside" | "refill" | "balance" | None
    target_date: date | None  # "YYYY-MM-DD" deadline for yearly/custom targets; None otherwise
    # Its target is snoozed this month: it asks for nothing.
    snoozed: bool = False
    # It has a target and more was assigned this month than it needs.
    overfunded: bool = False
    # What its repeats still have to spend this month, already in what it needs.
    repeats_due: int = 0
    # Its target's cost spread over a month, for Edit plan; None
    # without a target.
    cost_per_month: int | None = None
    # Moves to or from it this month that aren't undone, for category
    # detail's "N moves".
    moves: int = 0


class BudgetGroupResponse(BaseModel):
    id: UUID
    name: str
    sort_order: int
    is_hidden: bool
    available: int  # minor units: the Available of its categories that aren't hidden
    categories: list[BudgetCategoryResponse]


class EverydaySpending(BaseModel):
    """Spotlight's Everyday Spendings: the month's most-spent
    categories that aren't hidden, most first, and their Available together."""

    category_ids: list[UUID] = []
    available: int = 0


class BudgetResponse(BaseModel):
    month: str  # "YYYY-MM"
    tbb: int  # minor units: Ready to Assign
    groups: list[BudgetGroupResponse]
    # Edit plan's summary, over categories that aren't hidden: every target's
    # cost spread over a month.
    cost_to_be_me: int = 0
    # What those targets ask this month. Only older apps still show it.
    targets_this_month: int = 0
    # The Monthly income the user typed, less cost_to_be_me: below zero when it
    # doesn't cover it. None until they've typed one.
    income_left_over: int | None = None
    everyday: EverydaySpending = EverydaySpending()
    # What's still needed this month, over categories that aren't hidden or
    # overspent, which are listed by themselves: Spotlight's "₦X needed this
    # month".
    needed_this_month: int = 0
    total_debit: int = 0  # calculated on mobile


class AssignRequest(BaseModel):
    assigned: int  # minor units

    @field_validator("assigned")
    @classmethod
    def non_negative(cls, v: int) -> int:
        if v < 0:
            raise ValueError("assigned cannot be negative")
        return v


class AssignResponse(BudgetCategoryResponse):
    """The category after setting its Assigned, and the change that did it
    (null when the amount was already that)."""

    change_id: UUID | None = None


class MoveIn(BaseModel):
    """Money from one place to another. No category is Ready to Assign."""

    from_category_id: UUID | None = None
    to_category_id: UUID | None = None
    amount: int  # milliunits

    @field_validator("amount")
    @classmethod
    def positive(cls, v: int) -> int:
        if v <= 0:
            raise ValueError("amount must be positive")
        return v


class BudgetChangeRequest(BaseModel):
    """One action: an assignment, a move between categories, or covering an
    overspent category from one or more sources."""

    kind: Literal["assign", "move", "cover"]
    month: str = Field(pattern=r"^\d{4}-(0[1-9]|1[0-2])$")
    moves: list[MoveIn] = Field(min_length=1, max_length=20)


class CategoryRef(BaseModel):
    id: UUID
    name: str
    emoji: str | None = None


class BudgetMoveResponse(BaseModel):
    """One row of Recent moves. No category is Ready to Assign."""

    id: UUID
    change_id: UUID
    kind: Literal["assign", "move", "cover", "auto_assign"]
    month: str  # YYYY-MM
    from_category: CategoryRef | None
    to_category: CategoryRef | None
    amount: int  # milliunits
    created_at: datetime


class BudgetChangeResponse(BaseModel):
    id: UUID
    kind: Literal["assign", "move", "cover", "auto_assign"]
    month: str  # YYYY-MM
    created_at: datetime
    undone: bool
    moves: list[BudgetMoveResponse]


class BudgetMovesPage(BaseModel):
    moves: list[BudgetMoveResponse]
    # Pass back as ``cursor`` for the next, older page; null on the last.
    next_cursor: str | None


class TBBResponse(BaseModel):
    month: str
    tbb: int  # minor units


class UnderfundedCategoryResponse(BaseModel):
    id: UUID
    name: str
    available: int  # minor units
    required_this_month: int  # minor units
    shortfall: int  # minor units — the same, kept for older apps


class AutoAssignOption(BaseModel):
    """What one way of auto-assigning would do now."""

    strategy: AutoAssignStrategy
    # Minor units: how much it assigns. Below zero, how much it takes back.
    total_assigned: int
    # How many categories it changes.
    assignments_made: int
    # Ready to Assign afterwards. It can go below zero.
    ready_to_assign: int


class AutoAssignResponse(BaseModel):
    month: str
    # The change it made, for undo; null when nothing changed.
    change_id: UUID | None = None
    strategy: AutoAssignStrategy
    assignments_made: int
    total_assigned: (
        int  # minor units — net delta; positive = net increase, negative = net reduction
    )
    still_underfunded: list[UUID]  # underfunded strategy only: categories that still need money
