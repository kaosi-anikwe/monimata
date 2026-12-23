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

"""Bank alerts schemas (7k)."""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel


class ForwardingResponse(BaseModel):
    """The user's Forwarding Address, and whether Gmail has asked to use it."""

    address: str
    requested_at: datetime | None = None


class HeldAccountChoice(BaseModel):
    id: str
    name: str
    plan_id: str


class HeldGroupResponse(BaseModel):
    """Alerts held for the same reason and the same account.

    - ``unknown``: an account the user hasn't added; add it to bring them in.
      ``start_balance`` and ``start_date`` are what the account would start
      from, when an alert states a balance.
    - ``ambiguous``: one of ``accounts``; pick it.
    - ``closed``: ``accounts`` holds the closed account; reopen it.
    """

    key: str
    reason: Literal["unknown", "ambiguous", "closed"]
    bank_slug: str
    bank_name: str
    logo_url: str | None = None
    account_last4: str | None = None
    accounts: list[HeldAccountChoice] = []
    count: int
    first_at: datetime
    last_at: datetime
    start_balance: int | None = None
    start_date: datetime | None = None


class AssignHeldRequest(BaseModel):
    key: str
    account_id: str


class AssignHeldResponse(BaseModel):
    added: int
