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
from typing import Annotated
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    field_validator,
    model_validator,
)

# Room for the longest emoji sequences (families, flags with modifiers).
EMOJI_MAX = 16

# A group's or a category's name, trimmed.
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=50)]

# ── Category Groups ───────────────────────────────────────────────────────────


class CategoryGroupCreate(BaseModel):
    name: Name
    sort_order: int | None = None


class CategoryGroupUpdate(BaseModel):
    name: Name | None = None
    sort_order: int | None = None
    is_hidden: bool | None = None


class CategoryGroupResponse(BaseModel):
    id: UUID
    name: str
    sort_order: int
    is_hidden: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# ── Categories ────────────────────────────────────────────────────────────────


class CategoryCreate(BaseModel):
    group_id: UUID
    name: Name
    emoji: str | None = Field(default=None, max_length=EMOJI_MAX)
    sort_order: int | None = None


class CategoryUpdate(BaseModel):
    """Fields left out are unchanged; ``emoji: null`` removes the emoji."""

    name: Name | None = None
    emoji: str | None = Field(default=None, max_length=EMOJI_MAX)
    group_id: UUID | None = None
    sort_order: int | None = None
    is_hidden: bool | None = None


class CategoryResponse(BaseModel):
    id: UUID
    group_id: UUID
    name: str
    emoji: str | None
    sort_order: int
    is_hidden: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class CategoryGroupWithCategories(BaseModel):
    """Category group with its nested categories — used in budget and category list responses."""

    id: UUID
    name: str
    sort_order: int
    is_hidden: bool
    categories: list[CategoryResponse]

    model_config = ConfigDict(from_attributes=True)


class GroupLayout(BaseModel):
    id: UUID
    # Its categories, top to bottom.
    category_ids: list[UUID]


class CategoryLayout(BaseModel):
    """Every group of the plan, top to bottom, each with every one of its
    categories (Q115). A category listed under another group moves there."""

    groups: list[GroupLayout] = Field(min_length=1)


# ── Category Targets ──────────────────────────────────────────────────────────


class TargetFrequency(StrEnum):
    weekly = "weekly"
    monthly = "monthly"
    yearly = "yearly"
    custom = "custom"


class TargetBehavior(StrEnum):
    set_aside = "set_aside"
    refill = "refill"
    balance = "balance"


class CategoryTargetUpsert(BaseModel):
    frequency: TargetFrequency
    behavior: TargetBehavior = TargetBehavior.set_aside
    target_amount: int  # minor units, must be > 0
    day_of_week: int | None = None  # 0=Mon … 6=Sun; weekly only
    day_of_month: int | None = None  # 1-31; 0=last day; monthly only
    target_date: date | None = None  # yearly / custom due date
    repeats: bool = False  # custom only
    # Why the user wants it (Q119); blank means none.
    reason: Annotated[str, StringConstraints(strip_whitespace=True, max_length=60)] | None = None

    @field_validator("target_amount")
    @classmethod
    def amount_positive(cls, v: int) -> int:
        if v <= 0:
            raise ValueError("target_amount must be positive")
        return v

    @field_validator("reason")
    @classmethod
    def blank_is_none(cls, v: str | None) -> str | None:
        return v or None

    @model_validator(mode="after")
    def by_date_needs_a_date(self) -> CategoryTargetUpsert:
        if self.frequency == TargetFrequency.custom and self.target_date is None:
            raise ValueError("A target by a date needs its date")
        return self


class CategoryTargetResponse(BaseModel):
    id: UUID
    category_id: UUID
    frequency: TargetFrequency
    behavior: TargetBehavior
    target_amount: int
    day_of_week: int | None
    day_of_month: int | None
    target_date: date | None
    repeats: bool
    reason: str | None
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
