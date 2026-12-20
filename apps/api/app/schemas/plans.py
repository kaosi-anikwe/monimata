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

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field, field_validator

from app.models.plan import PlanRole
from app.services.plan_templates import Debt, Fun, Goal, HeardFrom, Household, Transport

PLAN_NAME_MAX = 60


class PlanNameRequest(BaseModel):
    name: str = Field(min_length=1, max_length=PLAN_NAME_MAX)

    @field_validator("name")
    @classmethod
    def strip(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("name cannot be blank")
        return v


class PlanTemplateRequest(BaseModel):
    """The questionnaire's answers that shape the starter plan."""

    goals: list[Goal] = Field(default_factory=list, max_length=len(Goal))
    household: list[Household] = Field(default_factory=list, max_length=len(Household))
    debts: list[Debt] = Field(default_factory=list, max_length=len(Debt))
    transport: list[Transport] = Field(default_factory=list, max_length=len(Transport))
    fun: list[Fun] = Field(default_factory=list, max_length=len(Fun))


class OnboardingAnswersRequest(PlanTemplateRequest):
    """Everything the questionnaire asked, kept with the plan it built."""

    heard_from: HeardFrom | None = None


class TemplateCategoryResponse(BaseModel):
    name: str
    emoji: str


class TemplateGroupResponse(BaseModel):
    name: str
    categories: list[TemplateCategoryResponse]


class PlanTemplateResponse(BaseModel):
    """The category groups a plan made from these answers starts with."""

    groups: list[TemplateGroupResponse]


class PlanCreateRequest(BaseModel):
    name: str | None = Field(default=None, max_length=PLAN_NAME_MAX)
    # From the questionnaire: the plan starts with the template these answers
    # build. Without it, the plan starts with the default categories.
    onboarding: OnboardingAnswersRequest | None = None

    @field_validator("name")
    @classmethod
    def strip(cls, v: str | None) -> str | None:
        return (v.strip() or None) if v is not None else None


class PlanSummary(BaseModel):
    """A plan as listed for the current user."""

    id: UUID
    name: str
    role: PlanRole  # the current user's role in it
    member_count: int
    created_at: datetime


class PlanMemberResponse(BaseModel):
    user_id: UUID
    username: str | None
    role: PlanRole
    joined_at: datetime


class PlanResponse(PlanSummary):
    members: list[PlanMemberResponse]
