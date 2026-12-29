# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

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
    # Two accounts at one bank can have the same name.
    last4: str | None = None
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
