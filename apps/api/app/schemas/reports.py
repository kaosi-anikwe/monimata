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

"""Pydantic schemas for the reports endpoints."""

from __future__ import annotations

from datetime import date, datetime
from enum import StrEnum
from uuid import UUID

from pydantic import BaseModel

# ── Enums ────────────────────────────────────────────────────────────────


class Granularity(StrEnum):
    daily = "daily"
    weekly = "weekly"
    monthly = "monthly"


# ── Monthly Summary ─────────────────────────────────────────────────────


class TopCategorySpend(BaseModel):
    category_id: UUID
    category_name: str
    group_name: str
    total_spent: int  # minor units, positive
    percentage: float  # 0–100


class MonthComparison(BaseModel):
    income_change_pct: float | None  # None if no prior month data
    expense_change_pct: float | None
    savings_change_pct: float | None


class MonthlySummaryResponse(BaseModel):
    month: str  # "YYYY-MM"
    total_income: int  # minor units
    total_expenses: int  # minor units, positive
    net_savings: int  # minor units (income - expenses)
    savings_rate: float  # 0–100; 0 when no income
    credit_count: int
    debit_count: int
    avg_daily_expense: int  # minor units
    top_categories: list[TopCategorySpend]
    comparison: MonthComparison


# ── Income vs Expense Trend ─────────────────────────────────────────────


class IncomeExpensePoint(BaseModel):
    month: str  # "YYYY-MM"
    income: int  # minor units
    expenses: int  # minor units, positive
    net: int  # minor units


class IncomeExpenseTrendResponse(BaseModel):
    points: list[IncomeExpensePoint]


# ── Spending by Category ────────────────────────────────────────────────


class CategorySpend(BaseModel):
    category_id: UUID
    category_name: str
    group_id: UUID
    group_name: str
    total_spent: int  # minor units, positive
    percentage: float  # 0–100
    transaction_count: int
    avg_transaction: int  # minor units


class SpendingByCategoryResponse(BaseModel):
    month: str  # "YYYY-MM"
    total_spent: int  # minor units
    categories: list[CategorySpend]


# ── Category Trend ──────────────────────────────────────────────────────


class CategoryTrendPoint(BaseModel):
    month: str  # "YYYY-MM"
    spent: int  # minor units, positive
    transaction_count: int


class CategoryTrendResponse(BaseModel):
    category_id: UUID
    category_name: str
    points: list[CategoryTrendPoint]


# ── Top Merchants ───────────────────────────────────────────────────────


class MerchantSpend(BaseModel):
    narration: str  # cleaned narration
    total_spent: int  # minor units, positive
    transaction_count: int
    avg_transaction: int  # minor units
    category_name: str | None
    last_date: datetime


class TopMerchantsResponse(BaseModel):
    month: str  # "YYYY-MM"
    merchants: list[MerchantSpend]


# ── Budget Performance ──────────────────────────────────────────────────


class BudgetCategoryPerformance(BaseModel):
    category_id: UUID
    category_name: str
    group_name: str
    assigned: int  # minor units
    spent: int  # minor units, positive (abs of activity)
    available: int  # minor units
    utilization_pct: float  # 0–100+; 0 when nothing assigned


class BudgetPerformanceResponse(BaseModel):
    month: str  # "YYYY-MM"
    total_assigned: int  # minor units
    total_spent: int  # minor units
    total_available: int  # minor units
    overall_utilization_pct: float
    categories: list[BudgetCategoryPerformance]


# ── Cash Flow ───────────────────────────────────────────────────────────


class CashFlowPoint(BaseModel):
    period: str  # "YYYY-MM-DD" for daily, "YYYY-Www" for weekly, "YYYY-MM" for monthly
    inflow: int  # minor units
    outflow: int  # minor units, positive
    net: int  # minor units


class CashFlowResponse(BaseModel):
    granularity: Granularity
    points: list[CashFlowPoint]


# ── Account Balances ────────────────────────────────────────────────────


class AccountBalance(BaseModel):
    account_id: str
    institution: str
    account_name: str
    alias: str | None
    account_type: str
    currency: str
    balance: int  # minor units


class AccountBalancesResponse(BaseModel):
    total_balance: int  # minor units (sum across all active accounts)
    accounts: list[AccountBalance]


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


# ── Age of Money ────────────────────────────────────────────────────────


class AgeOfMoneyResponse(BaseModel):
    age_days: float  # estimated days old the money you spend is
    total_balance: int  # minor units — current total across active accounts
    avg_daily_expense: int  # minor units — average daily outflow over lookback
    lookback_days: int  # how many days the average is computed over
    trend: float | None  # change vs previous period (positive = improving)
