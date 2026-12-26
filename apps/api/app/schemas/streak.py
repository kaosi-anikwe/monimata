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
    """The days in a row the user kept up with Review."""

    model_config = ConfigDict(from_attributes=True)

    today: date = Field(description="The day it is on the user's clock")
    days: int = Field(description="0 when none is running")
    best: int
    reviewed_today: bool
    week: list[StreakWeekDay] = Field(description="This week, Monday first")
