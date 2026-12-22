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
    required_this_month: int | None  # minor units — None when no target set
    progress: CategoryProgress
    target_amount: int | None  # minor units — None when no target set
    target_frequency: str | None  # "weekly" | "monthly" | "yearly" | "custom" | None
    target_behavior: str | None  # "set_aside" | "refill" | "balance" | None
    target_date: date | None  # "YYYY-MM-DD" deadline for yearly/custom targets; None otherwise
    # Its target is snoozed this month: it asks for nothing (Q116).
    snoozed: bool = False
    # It has a target and more was assigned this month than the target asked.
    overfunded: bool = False
    # Its target's cost spread over a month, for Edit plan (Q109); None
    # without a target.
    cost_per_month: int | None = None
    # Moves to or from it this month that aren't undone, for category
    # detail's "N moves" (Q117).
    moves: int = 0


class BudgetGroupResponse(BaseModel):
    id: UUID
    name: str
    sort_order: int
    is_hidden: bool
    available: int  # minor units: the Available of its categories that aren't hidden
    categories: list[BudgetCategoryResponse]


class EverydaySpending(BaseModel):
    """Spotlight's Everyday Spendings (Q124): the month's most-spent
    categories that aren't hidden, most first, and their Available together."""

    category_ids: list[UUID] = []
    available: int = 0


class BudgetResponse(BaseModel):
    month: str  # "YYYY-MM"
    tbb: int  # minor units: Ready to Assign
    groups: list[BudgetGroupResponse]
    # Edit plan's summary (Q109), over categories that aren't hidden:
    # every target's cost spread over a month, and what targets ask this month.
    cost_to_be_me: int = 0
    targets_this_month: int = 0
    everyday: EverydaySpending = EverydaySpending()
    # What targets still need this month, over categories that aren't
    # hidden: Spotlight's "₦X needed this month" (Q123).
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
    overspent category from one or more sources (Q101, Q103)."""

    kind: Literal["assign", "move", "cover"]
    month: str = Field(pattern=r"^\d{4}-(0[1-9]|1[0-2])$")
    moves: list[MoveIn] = Field(min_length=1, max_length=20)


class CategoryRef(BaseModel):
    id: UUID
    name: str
    emoji: str | None = None


class BudgetMoveResponse(BaseModel):
    """One row of Recent moves (Q104). No category is Ready to Assign."""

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
    shortfall: int  # minor units — required_this_month - available


class AutoAssignResponse(BaseModel):
    month: str
    # The change it made, for undo; null when nothing changed.
    change_id: UUID | None = None
    strategy: AutoAssignStrategy
    assignments_made: int
    total_assigned: (
        int  # minor units — net delta; positive = net increase, negative = net reduction
    )
    still_underfunded: list[
        UUID
    ]  # underfunded strategy only: categories TBB ran out before reaching
