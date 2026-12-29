# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

from __future__ import annotations

from enum import StrEnum

from pydantic import BaseModel, Field

from app.services.plan_templates import Goal, HeardFrom


class OnboardingPoint(StrEnum):
    """The onboarding questions, in the order they're asked, then the end."""

    first_name = "first_name"
    heard_from = "heard_from"
    goals = "goals"
    household = "household"
    debts = "debts"
    transport = "transport"
    fun = "fun"
    finished = "finished"


class OnboardingCountRequest(BaseModel):
    """What to count. Every value is one of ours, so nothing a person typed can
    get in."""

    reached: OnboardingPoint
    heard_from: HeardFrom | None = Field(None, description="Once they've answered it")
    goals: list[Goal] = Field(
        default_factory=list, max_length=len(Goal), description="Once they've answered it"
    )
