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

from datetime import date
from enum import StrEnum
from uuid import UUID

from pydantic import BaseModel, field_validator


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


class BudgetGroupResponse(BaseModel):
    id: UUID
    name: str
    sort_order: int
    is_hidden: bool
    available: int  # minor units: the Available of its categories that aren't hidden
    categories: list[BudgetCategoryResponse]


class BudgetResponse(BaseModel):
    month: str  # "YYYY-MM"
    tbb: int  # minor units: Ready to Assign
    groups: list[BudgetGroupResponse]
    total_debit: int = 0  # calculated on mobile


class AssignRequest(BaseModel):
    assigned: int  # minor units

    @field_validator("assigned")
    @classmethod
    def non_negative(cls, v: int) -> int:
        if v < 0:
            raise ValueError("assigned cannot be negative")
        return v


class MoveMoneyRequest(BaseModel):
    from_category_id: UUID
    to_category_id: UUID
    amount: int  # minor units
    month: str  # "YYYY-MM"

    @field_validator("amount")
    @classmethod
    def positive(cls, v: int) -> int:
        if v <= 0:
            raise ValueError("amount must be positive")
        return v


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
    strategy: AutoAssignStrategy
    assignments_made: int
    total_assigned: (
        int  # minor units — net delta; positive = net increase, negative = net reduction
    )
    still_underfunded: list[
        UUID
    ]  # underfunded strategy only: categories TBB ran out before reaching
