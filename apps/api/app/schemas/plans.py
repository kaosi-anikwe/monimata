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

from pydantic import BaseModel, Field, field_validator, model_validator

from app.core.currencies import DEFAULT_CURRENCY, is_supported
from app.models.plan import PlanRole
from app.services.plan_templates import Debt, Fun, Goal, HeardFrom, Household, Transport

PLAN_NAME_MAX = 60


def _currency(v: str) -> str:
    v = v.strip().upper()
    if not is_supported(v):
        raise ValueError(f"{v} isn't a currency a plan can use")
    return v


class PlanUpdateRequest(BaseModel):
    """Rename the plan, change its currency, or both. A new currency relabels
    every amount; nothing is converted."""

    name: str | None = Field(default=None, min_length=1, max_length=PLAN_NAME_MAX)
    currency: str | None = Field(default=None, description="ISO 4217 code, e.g. NGN")

    @field_validator("name")
    @classmethod
    def strip(cls, v: str | None) -> str | None:
        if v is None:
            return None
        v = v.strip()
        if not v:
            raise ValueError("name cannot be blank")
        return v

    @field_validator("currency")
    @classmethod
    def known_currency(cls, v: str | None) -> str | None:
        return _currency(v) if v is not None else None

    @model_validator(mode="after")
    def something_to_change(self) -> PlanUpdateRequest:
        if self.name is None and self.currency is None:
            raise ValueError("give a name or a currency")
        return self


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
    # build. Without it or `categories_from`, the plan starts with the default
    # categories.
    onboarding: OnboardingAnswersRequest | None = None
    categories_from: UUID | None = Field(
        default=None,
        description="Start with the groups and categories one of the user's plans shows, "
        "without their targets or money",
    )
    currency: str = Field(default=DEFAULT_CURRENCY, description="ISO 4217 code, e.g. NGN")

    @field_validator("name")
    @classmethod
    def strip(cls, v: str | None) -> str | None:
        return (v.strip() or None) if v is not None else None

    @field_validator("currency")
    @classmethod
    def known_currency(cls, v: str) -> str:
        return _currency(v)

    @model_validator(mode="after")
    def one_start(self) -> PlanCreateRequest:
        if self.onboarding is not None and self.categories_from is not None:
            raise ValueError("start from the answers or from a plan, not both")
        return self


class PlanSummary(BaseModel):
    """A plan as listed for the current user."""

    id: UUID
    name: str
    # ISO 4217; every amount in the plan is in this currency's minor units.
    currency: str
    role: PlanRole  # the current user's role in it
    owner_name: str
    # Its owner's subscription has ended: it can be exported, handed over or
    # left, and nothing else, until they renew.
    is_locked: bool
    member_count: int
    created_at: datetime


class PlanMemberResponse(BaseModel):
    user_id: UUID
    name: str
    role: PlanRole
    joined_at: datetime


class PlanResponse(PlanSummary):
    members: list[PlanMemberResponse]
    # Its currency can change until it has any.
    has_transactions: bool
