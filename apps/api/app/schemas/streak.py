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
    milestone: int | None = Field(
        description="7, 30, 100 or 365, when today's review reached it or quiet days did since "
        "the review before"
    )
    week: list[StreakWeekDay] = Field(description="This week, Monday first")
