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

"""What the Reports send. Amounts are minor units; spending is positive."""

from __future__ import annotations

from datetime import date
from enum import StrEnum
from uuid import UUID

from pydantic import BaseModel


class SpendingBy(StrEnum):
    category = "category"
    merchant = "merchant"


# ── Spending ─────────────────────────────────────────────────────────────


class SpendingRow(BaseModel):
    """What one category or merchant took of a period."""

    # Null for a merchant, and for what has no category.
    category_id: UUID | None
    # What a merchant's transactions share, to ask for them by. Null for a
    # category, and for transactions that don't say who they were with.
    merchant: str | None
    # Null where the row has neither: "Uncategorised", or no merchant.
    name: str | None
    emoji: str | None
    # Below zero when more was refunded than spent.
    spent: int
    # Of everything spent in the period, 0 to 1.
    share: float
    transactions: int


class SpendingRest(BaseModel):
    """The merchants after the ones listed, together."""

    merchants: int
    spent: int
    share: float


class SpendingPeriod(BaseModel):
    # "YYYY-MM"; null for every month together.
    month: str | None
    spent: int
    # Most first.
    rows: list[SpendingRow]
    rest: SpendingRest | None = None


class SpendingResponse(BaseModel):
    by: SpendingBy
    # Oldest first, up to this month. Never fewer than six, so the first ones
    # can be from before there was anything.
    months: list[SpendingPeriod]
    whole: SpendingPeriod
    # The month of the first transaction. Null when there's none.
    first_month: str | None
    # What a month comes to, over the months known in full. Null until two are.
    average: int | None


# ── Reflect ──────────────────────────────────────────────────────────────


class MonthSoFar(BaseModel):
    # The last day counted.
    until: date
    income: int
    spent: int
    # Income less spending; below zero when more was spent.
    left: int


class OverviewResponse(BaseModel):
    """What the Reflect tab opens with."""

    this_month: MonthSoFar
    # Last month up to the same day. Null when it isn't known in full.
    last_month: MonthSoFar | None
    # This month's spending by category.
    spending: SpendingPeriod
    # The month of the first transaction. Null when there's none.
    first_month: str | None


# ── Recurring Commitments ───────────────────────────────────────────────


class RecurringCommitment(BaseModel):
    transaction_id: str  # the latest one, which the next copies
    narration: str
    amount: int  # minor units
    type: str  # "debit" | "credit" | "transfer"
    frequency: str
    next_due: date
    ends_on: date | None
    category_name: str | None
    account_name: str | None


class RecurringCommitmentsResponse(BaseModel):
    total_monthly_outflow: int  # minor units — estimated monthly recurring debits
    total_monthly_inflow: int  # minor units — estimated monthly recurring credits
    active_count: int
    commitments: list[RecurringCommitment]
