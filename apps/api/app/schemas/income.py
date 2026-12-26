# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Where a plan's money comes from each month."""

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
