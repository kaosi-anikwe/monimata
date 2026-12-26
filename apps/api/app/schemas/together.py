# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel

from app.models.plan import PlanRole
from app.services.together import InviteState, TakeOver


class PersonResponse(BaseModel):
    user_id: UUID
    name: str


class TogetherMemberResponse(PersonResponse):
    role: PlanRole
    joined_at: datetime
    # Whether they could own the plan. Only the owner sees it, about the others.
    take_over: TakeOver | None


class InviteResponse(BaseModel):
    id: UUID
    # Who it's for, when they were picked; a link is for whoever opens it first.
    name: str | None
    link: str | None
    expires_at: datetime


class TogetherResponse(BaseModel):
    """Who shares the plan, the user first. Only its owner gets the rest."""

    members: list[TogetherMemberResponse]
    invites: list[InviteResponse]
    # How many more people the owner can invite, over all their plans.
    places_left: int
    # People in the owner's other plans, who can be added without a link.
    known: list[PersonResponse]


class InviteRequest(BaseModel):
    """Without ``user_id``, a link to send."""

    user_id: UUID | None = None


class OwnerRequest(BaseModel):
    user_id: UUID


class InvitePreviewResponse(BaseModel):
    plan_name: str
    owner_name: str
    state: InviteState
    # When the user is in it already.
    plan_id: UUID | None
    # The user's own accounts that are in this plan too. Joining closes them in
    # the user's other plans.
    accounts_in_both: list[str]


class JoinedResponse(BaseModel):
    plan_id: UUID
