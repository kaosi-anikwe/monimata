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
"""Where a plan's money comes from each month (Q108)."""

from __future__ import annotations

from typing import Annotated
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)]


class IncomeSourceIn(BaseModel):
    name: Name
    amount: int = Field(ge=0)  # minor units a month


class IncomeRequest(BaseModel):
    """The plan's whole list, in order; it replaces what was there."""

    sources: list[IncomeSourceIn] = Field(max_length=20)


class IncomeSourceResponse(BaseModel):
    id: UUID
    name: str
    amount: int

    model_config = ConfigDict(from_attributes=True)


class IncomeResponse(BaseModel):
    sources: list[IncomeSourceResponse]
    total: int  # minor units a month: Monthly income on Edit plan
