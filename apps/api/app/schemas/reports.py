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
from typing import Literal
from uuid import UUID

from pydantic import BaseModel

from app.schemas.transactions import RepeatFrequency


class SpendingBy(StrEnum):
    category = "category"
    merchant = "merchant"


class ReportRow(BaseModel):
    """One category's or merchant's part of a period."""

    # Null for a merchant, and for what has no category.
    category_id: UUID | None
    # What a merchant's transactions share, to ask for them by. Null for a
    # category, and for transactions that don't say who they were with.
    merchant: str | None
    # Null where the row has neither: "Uncategorised", or no merchant.
    name: str | None
    emoji: str | None
    # Spending is below zero when more was refunded than spent.
    amount: int
    # Of all of the period's, 0 to 1.
    share: float
    transactions: int


class ReportRest(BaseModel):
    """The merchants after the ones listed, together."""

    merchants: int
    amount: int
    share: float


# ── Spending ─────────────────────────────────────────────────────────────


class SpendingPeriod(BaseModel):
    # "YYYY-MM"; null for every month together.
    month: str | None
    spent: int
    # Most first.
    rows: list[ReportRow]
    rest: ReportRest | None = None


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


# ── Income and spending ──────────────────────────────────────────────────


class FlowPeriod(BaseModel):
    # "YYYY-MM"; null for every month together.
    month: str | None
    income: int
    spent: int
    # Income less spending; below zero when more was spent.
    left: int
    # The part of the income that's left, 0 to 1. Null when none is.
    kept: float | None
    spent_a_day: int
    # Who paid, most first.
    rows: list[ReportRow]
    rest: ReportRest | None = None


class FlowAverage(BaseModel):
    income: int
    spent: int
    left: int


class FlowResponse(BaseModel):
    # As Spending's.
    months: list[FlowPeriod]
    whole: FlowPeriod
    first_month: str | None
    average: FlowAverage | None


# ── Net worth ────────────────────────────────────────────────────────────


class AccountBalance(BaseModel):
    account_id: UUID
    balance: int


class NetWorthMonth(BaseModel):
    """The accounts at the end of a month, or now for this one."""

    month: str
    # Null before anything is known.
    total: int | None
    # The accounts above zero together, and the overdrawn ones, below zero.
    have: int
    overdrawn: int
    # Money that came or went in the month. An account MoniMata first knew
    # about in it only adds what moved since. Null when nothing was known
    # before it.
    change: int | None
    # The accounts known by then.
    accounts: list[AccountBalance]


class NetWorthResponse(BaseModel):
    # Oldest first, up to now. Never fewer than six.
    months: list[NetWorthMonth]
    first_month: str | None


# ── Age of money ─────────────────────────────────────────────────────────


class AgeOfMoneyMonth(BaseModel):
    """How old money was when it was spent, at the end of a month, or now."""

    month: str
    # Null until there have been enough payments.
    days: int | None
    # Against the month before. Null when it has no age.
    change: int | None


class AgeOfMoneyResponse(BaseModel):
    # Oldest first, up to now. Never fewer than six.
    months: list[AgeOfMoneyMonth]
    first_month: str | None
    # How many more payments it takes until there's an age.
    payments_left: int


# ── What repeats ─────────────────────────────────────────────────────────


class ReportRepeat(BaseModel):
    transaction_id: UUID  # the latest one, which the next copies
    name: str
    emoji: str | None
    amount: int
    type: Literal["debit", "credit", "transfer"]
    frequency: RepeatFrequency
    next_due: date
    ends_on: date | None
    account_name: str


class RepeatsResponse(BaseModel):
    # What they come to in a month. A transfer moves money within the plan, so
    # it's in neither.
    out_a_month: int
    in_a_month: int
    # Soonest first.
    repeats: list[ReportRepeat]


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
    # Null when no account counts in it.
    net_worth: NetWorthMonth | None
    age_of_money: AgeOfMoneyMonth
    payments_left: int
    repeats: RepeatsResponse
    # The month of the first transaction. Null when there's none.
    first_month: str | None
