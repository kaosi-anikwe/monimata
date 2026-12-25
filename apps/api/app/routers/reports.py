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

"""
Reports: what the Plan's transactions add up to. ``app/services/reports.py``
says what each one counts.
"""

from __future__ import annotations

from collections.abc import Iterable
from datetime import date
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Query as Found
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import CurrentPlan, get_current_plan
from app.models.recurring_rule import RecurringRule
from app.models.transaction import Transaction
from app.schemas.reports import (
    AccountBalance,
    AgeOfMoneyMonth,
    AgeOfMoneyResponse,
    FlowAverage,
    FlowPeriod,
    FlowResponse,
    MonthSoFar,
    NetWorthMonth,
    NetWorthResponse,
    OverviewResponse,
    RepeatsResponse,
    ReportRepeat,
    ReportRest,
    ReportRow,
    SpendingBy,
    SpendingPeriod,
    SpendingResponse,
)
from app.schemas.transactions import TransactionListResponse
from app.services import age_of_money as ages
from app.services import net_worth as worth
from app.services import recurring, reports
from app.services.budget_engine import parse_month

router = APIRouter()

_MONTH = r"^\d{4}-(0[1-9]|1[0-2])$"


# ── Helpers ──────────────────────────────────────────────────────────────


def _scope(
    account_id: list[UUID] = Query([], description="Only these accounts; all when left out"),
    category_id: list[UUID] = Query([], description="Only these categories; all when left out"),
    uncategorised: bool = Query(False, description="Money out without a category as well"),
    merchant: str | None = Query(None, description="Only this merchant, as a row names it"),
    plan: CurrentPlan = Depends(get_current_plan),
) -> reports.Scope:
    return reports.Scope(
        plan_id=plan.id,
        account_ids=tuple(str(i) for i in account_id),
        category_ids=tuple(str(i) for i in category_id),
        uncategorised=uncategorised,
        merchant=merchant,
    )


def _count(
    months: int | None = Query(None, ge=1, le=120, description="How many; all when left out"),
) -> int | None:
    return months


def _label(month: date | None) -> str | None:
    return month.strftime("%Y-%m") if month else None


def _rows(
    period: reports.Period, names: dict[str, reports.Name], most: int | None = None
) -> tuple[list[ReportRow], ReportRest | None]:
    """A period's rows, named and with their shares, and what's left of them
    after the ``most`` listed."""
    # Refunds that outdid what was spent have no part of it.
    total = sum(r.amount for r in period.rows if r.amount > 0)

    def share(part: int) -> float:
        return max(0, part) / total if total else 0

    rows = []
    for r in period.rows[:most]:
        known = names.get(r.merchant or r.category_id or "")
        rows.append(
            ReportRow(
                category_id=UUID(r.category_id) if r.category_id else None,
                merchant=r.merchant,
                name=known.name if known else None,
                emoji=known.emoji if known else None,
                amount=r.amount,
                share=share(r.amount),
                transactions=r.transactions,
            )
        )
    rest = period.rows[most:] if most is not None else []
    left = sum(r.amount for r in rest)
    return rows, ReportRest(merchants=len(rest), amount=left, share=share(left)) if rest else None


def _listed(periods: Iterable[reports.Period]) -> set[str]:
    """The merchants a report lists by name."""
    return {r.merchant for p in periods for r in p.rows[: reports.MOST_MERCHANTS] if r.merchant}


def _spending(
    db: Session, scope: reports.Scope, periods: list[reports.Period], by: SpendingBy
) -> list[SpendingPeriod]:
    by_merchant = by == SpendingBy.merchant
    names = (
        reports.merchant_names(db, scope, _listed(periods))
        if by_merchant
        else reports.category_names(db, scope.plan_id)
    )
    sent = []
    for period in periods:
        rows, rest = _rows(period, names, reports.MOST_MERCHANTS if by_merchant else None)
        sent.append(
            SpendingPeriod(month=_label(period.month), spent=period.total, rows=rows, rest=rest)
        )
    return sent


def _page(found: Found[Transaction], page: int, limit: int) -> TransactionListResponse:
    return TransactionListResponse.model_validate(
        {
            "items": found.offset((page - 1) * limit).limit(limit).all(),
            "total": found.count(),
            "page": page,
            "limit": limit,
        }
    )


# ── Reflect ──────────────────────────────────────────────────────────────


@router.get("/overview", response_model=OverviewResponse)
def overview(
    plan: CurrentPlan = Depends(get_current_plan), db: Session = Depends(get_db)
) -> OverviewResponse:
    """This month so far and each report in brief, for the Reflect tab."""
    scope = reports.Scope(plan.id)
    months = reports.months_of(db, scope, 1)
    now, before = reports.this_month(db, scope, months)
    *_, this, _whole = reports.spending(db, scope, months)
    held, known = worth.net_worth(db, plan.id, 1)
    age = _ages(db, plan.id, 1)

    def so_far(month: reports.SoFar) -> MonthSoFar:
        return MonthSoFar(
            until=month.until,
            income=month.income,
            spent=month.spent,
            left=month.income - month.spent,
        )

    return OverviewResponse(
        this_month=so_far(now),
        last_month=so_far(before) if before else None,
        spending=_spending(db, scope, [this], SpendingBy.category)[0],
        net_worth=_worth(held[-1]) if known else None,
        age_of_money=age.months[-1],
        payments_left=age.payments_left,
        repeats=_repeats(db, plan.id),
        first_month=_label(months.first),
    )


# ── Spending ─────────────────────────────────────────────────────────────


@router.get("/spending", response_model=SpendingResponse)
def spending(
    count: int | None = Depends(_count),
    by: SpendingBy = SpendingBy.category,
    scope: reports.Scope = Depends(_scope),
    db: Session = Depends(get_db),
) -> SpendingResponse:
    """Spending in every month, and in all of them together, by category or
    merchant."""
    months = reports.months_of(db, scope, count)
    periods = reports.spending(db, scope, months, by_merchant=by == SpendingBy.merchant)
    *each, whole = _spending(db, scope, periods, by)
    return SpendingResponse(
        by=by,
        months=each,
        whole=whole,
        first_month=_label(months.first),
        average=months.average({p.month: p.total for p in periods if p.month}),
    )


@router.get("/spending/transactions", response_model=TransactionListResponse)
def spending_transactions(
    first: str = Query(..., pattern=_MONTH, description="YYYY-MM"),
    last: str = Query(..., pattern=_MONTH, description="YYYY-MM, included"),
    page: int = Query(1, ge=1),
    limit: int = Query(30, ge=1, le=100),
    scope: reports.Scope = Depends(_scope),
    db: Session = Depends(get_db),
) -> TransactionListResponse:
    """The transactions behind a report's spending."""
    found = reports.spending_transactions(db, scope, parse_month(first), parse_month(last))
    return _page(found, page, limit)


# ── Income and spending ──────────────────────────────────────────────────


@router.get("/income-and-spending", response_model=FlowResponse)
def income_and_spending(
    count: int | None = Depends(_count),
    scope: reports.Scope = Depends(_scope),
    db: Session = Depends(get_db),
) -> FlowResponse:
    """What came in and what was spent in every month, and in all of them
    together, with who paid. Categories only narrow the spending: income has
    none."""
    months = reports.months_of(db, scope, count)
    income = reports.income(db, scope, months)
    spent = reports.spending(db, scope, months)
    names = reports.merchant_names(db, scope, _listed(income), paid_us=True)

    def flow(came: reports.Period, went: reports.Period) -> FlowPeriod:
        rows, rest = _rows(came, names, reports.MOST_MERCHANTS)
        left = came.total - went.total
        return FlowPeriod(
            month=_label(came.month),
            income=came.total,
            spent=went.total,
            left=left,
            kept=min(1, left / came.total) if came.total > 0 and left > 0 else None,
            spent_a_day=round(went.total / months.days(came.month)),
            rows=rows,
            rest=rest,
        )

    *each, whole = [flow(came, went) for came, went in zip(income, spent, strict=True)]
    income_average = months.average({p.month: p.total for p in income if p.month})
    spent_average = months.average({p.month: p.total for p in spent if p.month})
    return FlowResponse(
        months=each,
        whole=whole,
        first_month=_label(months.first),
        average=FlowAverage(
            income=income_average, spent=spent_average, left=income_average - spent_average
        )
        if income_average is not None and spent_average is not None
        else None,
    )


@router.get("/income/transactions", response_model=TransactionListResponse)
def income_transactions(
    first: str = Query(..., pattern=_MONTH, description="YYYY-MM"),
    last: str = Query(..., pattern=_MONTH, description="YYYY-MM, included"),
    page: int = Query(1, ge=1),
    limit: int = Query(30, ge=1, le=100),
    scope: reports.Scope = Depends(_scope),
    db: Session = Depends(get_db),
) -> TransactionListResponse:
    """The transactions behind a report's income."""
    found = reports.income_transactions(db, scope, parse_month(first), parse_month(last))
    return _page(found, page, limit)


# ── Net worth ────────────────────────────────────────────────────────────


def _worth(month: worth.Worth) -> NetWorthMonth:
    balances = month.balances
    return NetWorthMonth(
        month=month.month.strftime("%Y-%m"),
        total=month.total if balances else None,
        have=sum(b for b in balances.values() if b > 0),
        overdrawn=sum(b for b in balances.values() if b < 0),
        change=month.change,
        accounts=[AccountBalance(account_id=UUID(i), balance=b) for i, b in balances.items()],
    )


@router.get("/net-worth", response_model=NetWorthResponse)
def net_worth(
    count: int | None = Depends(_count),
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> NetWorthResponse:
    """What the accounts held at the end of every month, and hold now."""
    months, first = worth.net_worth(db, plan.id, count)
    return NetWorthResponse(months=[_worth(m) for m in months], first_month=_label(first))


# ── Age of money ─────────────────────────────────────────────────────────


def _ages(db: Session, plan_id: str, count: int | None) -> AgeOfMoneyResponse:
    months, first, payments_left = ages.age_of_money(db, plan_id, count)
    return AgeOfMoneyResponse(
        months=[
            AgeOfMoneyMonth(month=m.month.strftime("%Y-%m"), days=m.days, change=m.change)
            for m in months
        ],
        first_month=_label(first),
        payments_left=payments_left,
    )


@router.get("/age-of-money", response_model=AgeOfMoneyResponse)
def age_of_money(
    count: int | None = Depends(_count),
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> AgeOfMoneyResponse:
    """How long money sat before it was spent, at the end of every month and
    now."""
    return _ages(db, plan.id, count)


# ── What repeats ─────────────────────────────────────────────────────────

# How many times a month each comes round.
_A_MONTH = {
    "daily": 365 / 12,
    "weekly": 52 / 12,
    "biweekly": 26 / 12,
    "monthly": 1,
    "yearly": 1 / 12,
}


def _repeats(db: Session, plan_id: str) -> RepeatsResponse:
    rules = (
        db.query(RecurringRule)
        .filter(RecurringRule.plan_id == plan_id)
        .order_by(RecurringRule.next_due, RecurringRule.created_at)
        .all()
    )
    a_month = {"debit": 0, "credit": 0, "transfer": 0}
    repeats = []
    for rule in rules:
        # The next one copies the latest.
        last = recurring.latest(db, rule)
        if last is None:
            continue
        amount = abs(last.amount)
        kind = "transfer" if last.transfer_id is not None else last.type
        a_month[kind] += round(amount * _A_MONTH[rule.frequency])
        repeats.append(
            ReportRepeat.model_validate(
                {
                    "transaction_id": last.id,
                    "name": last.display_name,
                    "emoji": last.category.emoji if last.category else None,
                    "amount": amount,
                    "type": kind,
                    "frequency": rule.frequency,
                    "next_due": rule.next_due,
                    "ends_on": rule.ends_on,
                    "account_name": last.account.alias or last.account.account_name,
                }
            )
        )
    return RepeatsResponse(
        out_a_month=a_month["debit"], in_a_month=a_month["credit"], repeats=repeats
    )


@router.get("/repeats", response_model=RepeatsResponse)
def repeats(
    plan: CurrentPlan = Depends(get_current_plan), db: Session = Depends(get_db)
) -> RepeatsResponse:
    """What repeats, soonest first, with what it comes to in a month."""
    return _repeats(db, plan.id)
