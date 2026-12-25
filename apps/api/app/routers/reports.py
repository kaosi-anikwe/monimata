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

from datetime import date
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import CurrentPlan, get_current_plan
from app.models.recurring_rule import RecurringRule
from app.schemas.reports import (
    MonthSoFar,
    OverviewResponse,
    RecurringCommitment,
    RecurringCommitmentsResponse,
    SpendingBy,
    SpendingPeriod,
    SpendingResponse,
    SpendingRest,
    SpendingRow,
)
from app.schemas.transactions import TransactionListResponse
from app.services import reports
from app.services.budget_engine import parse_month
from app.services.recurring import latest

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


def _label(month: date | None) -> str | None:
    return month.strftime("%Y-%m") if month else None


def _send(
    db: Session, scope: reports.Scope, periods: list[reports.Period], by: SpendingBy
) -> list[SpendingPeriod]:
    """Periods as the app shows them: named, with each row's share, and with
    the smallest merchants together."""
    most = reports.MOST_MERCHANTS if by == SpendingBy.merchant else None
    if by == SpendingBy.merchant:
        listed = {r.merchant for p in periods for r in p.rows[:most] if r.merchant}
        names = reports.merchant_names(db, scope, listed)
    else:
        names = reports.category_names(db, scope.plan_id)

    sent = []
    for period in periods:
        # Refunds that outdid what was spent have no part of it.
        spent = sum(r.spent for r in period.rows if r.spent > 0)

        def share(part: int, spent: int = spent) -> float:
            return max(0, part) / spent if spent else 0

        rows, rest = period.rows[:most], period.rows[most:] if most else []
        sent.append(
            SpendingPeriod(
                month=_label(period.month),
                spent=period.spent,
                rows=[
                    SpendingRow(
                        category_id=UUID(r.category_id) if r.category_id else None,
                        merchant=r.merchant,
                        name=known.name if known else None,
                        emoji=known.emoji if known else None,
                        spent=r.spent,
                        share=share(r.spent),
                        transactions=r.transactions,
                    )
                    for r in rows
                    for known in [names.get(r.merchant or r.category_id or "")]
                ],
                rest=SpendingRest(
                    merchants=len(rest),
                    spent=sum(r.spent for r in rest),
                    share=share(sum(r.spent for r in rest)),
                )
                if rest
                else None,
            )
        )
    return sent


# ── Reflect ──────────────────────────────────────────────────────────────


@router.get("/overview", response_model=OverviewResponse)
def overview(
    plan: CurrentPlan = Depends(get_current_plan), db: Session = Depends(get_db)
) -> OverviewResponse:
    """This month so far, for the Reflect tab."""
    scope = reports.Scope(plan.id)
    months = reports.months_of(db, scope, 1)
    now, before = reports.this_month(db, scope, months)
    *_, this, _whole = reports.spending(db, scope, months)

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
        spending=_send(db, scope, [this], SpendingBy.category)[0],
        first_month=_label(months.first),
    )


# ── Spending ─────────────────────────────────────────────────────────────


@router.get("/spending", response_model=SpendingResponse)
def spending(
    months: int | None = Query(None, ge=1, le=120, description="How many; all when left out"),
    by: SpendingBy = SpendingBy.category,
    scope: reports.Scope = Depends(_scope),
    db: Session = Depends(get_db),
) -> SpendingResponse:
    """Spending in every month, and in all of them together, by category or
    merchant."""
    span = reports.months_of(db, scope, months)
    periods = reports.spending(db, scope, span, by_merchant=by == SpendingBy.merchant)
    average = span.average({p.month: p.spent for p in periods if p.month})
    *each, whole = _send(db, scope, periods, by)
    return SpendingResponse(
        by=by, months=each, whole=whole, first_month=_label(span.first), average=average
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
    query = reports.spending_transactions(db, scope, parse_month(first), parse_month(last))
    return TransactionListResponse.model_validate(
        {
            "items": query.offset((page - 1) * limit).limit(limit).all(),
            "total": query.count(),
            "page": page,
            "limit": limit,
        }
    )


# ── What repeats ────────────────────────────────────────────

_MONTHLY_MULTIPLIERS: dict[str, float] = {
    "daily": 30.0,
    "weekly": 4.33,
    "biweekly": 2.17,
    "monthly": 1.0,
    "yearly": 1 / 12,
}


@router.get("/recurring-commitments", response_model=RecurringCommitmentsResponse)
def recurring_commitments(
    db: Session = Depends(get_db),
    plan: CurrentPlan = Depends(get_current_plan),
):
    """What repeats, soonest first, with the money in and out it comes to in a
    month. A Transfer moves money within the Plan, so it's in neither."""
    rules = (
        db.query(RecurringRule)
        .filter(RecurringRule.plan_id == plan.id)
        .order_by(RecurringRule.next_due)
        .all()
    )

    commitments: list[RecurringCommitment] = []
    total_monthly_out = 0
    total_monthly_in = 0

    for rule in rules:
        # The next one copies the latest.
        last = latest(db, rule)
        if last is None:
            continue
        monthly_amount = int(abs(last.amount) * _MONTHLY_MULTIPLIERS[rule.frequency])
        if last.transfer_id is not None:
            pass
        elif last.type == "debit":
            total_monthly_out += monthly_amount
        else:
            total_monthly_in += monthly_amount
        commitments.append(
            RecurringCommitment(
                transaction_id=last.id,
                narration=last.display_name,
                amount=abs(last.amount),
                type="transfer" if last.transfer_id is not None else last.type,
                frequency=rule.frequency,
                next_due=rule.next_due,
                ends_on=rule.ends_on,
                category_name=last.category.name if last.category else None,
                account_name=last.account.alias or last.account.account_name,
            )
        )

    return RecurringCommitmentsResponse(
        total_monthly_outflow=total_monthly_out,
        total_monthly_inflow=total_monthly_in,
        active_count=len(commitments),
        commitments=commitments,
    )
