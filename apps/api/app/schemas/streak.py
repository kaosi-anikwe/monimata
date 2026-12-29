# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""The Streak."""

from __future__ import annotations

from datetime import date

from pydantic import BaseModel, ConfigDict, Field

from app.models.streak_day import DayKind


class StreakWeekDay(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    day: date
    kind: DayKind | None = Field(
        description="What the day did. None when it's still to come, or no Streak was running"
    )


class StreakResponse(BaseModel):
    """The days in a row the user reviewed, added or edited a Transaction."""

    model_config = ConfigDict(from_attributes=True)

    today: date = Field(description="The day it is on the user's clock")
    days: int = Field(description="0 when none is running")
    best: int
    reviewed_today: bool = Field(
        description="Whether today counts: they reviewed, added or edited a Transaction"
    )
    week: list[StreakWeekDay] = Field(description="This week, Monday first")
