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
Budget router: the month view, assign, move money, Ready to Assign,
underfunded categories and auto-assign.

Every figure comes from ``app.services.budget_engine.Ledger``; this module
only stores Assigned.
"""

from __future__ import annotations

import logging
import math
import uuid
from dataclasses import asdict
from datetime import date, datetime

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core import clock
from app.core.database import get_db
from app.core.deps import CurrentPlan, get_current_plan
from app.core.money import round_up
from app.models.category import Category, CategoryGroup
from app.models.target import CategoryTarget
from app.schemas.budget import (
    AssignRequest,
    AutoAssignResponse,
    AutoAssignStrategy,
    BudgetCategoryResponse,
    BudgetGroupResponse,
    BudgetResponse,
    CategoryProgress,
    MoveMoneyRequest,
    TBBResponse,
    UnderfundedCategoryResponse,
)
from app.services.budget_engine import (
    CategoryMonth,
    Ledger,
    assignment_row,
    parse_month,
)
from app.services.budget_logic import category_progress, required_this_month

logger = logging.getLogger(__name__)
router = APIRouter()

_MONTH_PATTERN = r"^\d{4}-(0[1-9]|1[0-2])$"


def _month_param(
    month: str | None = Query(None, description="YYYY-MM", pattern=_MONTH_PATTERN),
) -> str:
    """The requested month, or the current one (worked out per request)."""
    return month or clock.current_month().strftime("%Y-%m")


def _prev_month(m: date) -> date:
    return date(m.year - 1, 12, 1) if m.month == 1 else date(m.year, m.month - 1, 1)


def _targets_by_category(db: Session, category_ids: list[str]) -> dict[str, CategoryTarget]:
    if not category_ids:
        return {}
    targets = db.query(CategoryTarget).filter(CategoryTarget.category_id.in_(category_ids)).all()
    return {str(t.category_id): t for t in targets}


def _category_response(
    cat: Category,
    cm: CategoryMonth,
    target: CategoryTarget | None,
    today: date,
    currency: str,
) -> BudgetCategoryResponse:
    required = required_this_month(target, cm, today, currency)
    return BudgetCategoryResponse(
        id=uuid.UUID(cat.id),
        name=cat.name,
        emoji=cat.emoji,
        sort_order=cat.sort_order,
        is_hidden=cat.is_hidden,
        carried_over=cm.carried_over,
        assigned=cm.assigned,
        activity=cm.activity,
        available=cm.available,
        required_this_month=required,
        progress=CategoryProgress(**asdict(category_progress(target, cm, required))),
        target_amount=target.target_amount if target else None,
        target_frequency=target.frequency if target else None,
        target_behavior=target.behavior if target else None,
        target_date=target.target_date if target else None,
    )


def _get_category_or_404(db: Session, category_id: str, plan_id: str) -> Category:
    cat = db.query(Category).filter(Category.id == category_id, Category.plan_id == plan_id).first()
    if cat is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=f"Category {category_id} not found"
        )
    return cat


# ── GET /budget?month= ────────────────────────────────────────────────────────


@router.get("", response_model=BudgetResponse)
def get_budget(
    month: str = Depends(_month_param),
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> BudgetResponse:
    """
    Full budget view for a month: all groups → categories with carried over /
    assigned / activity / available / required_this_month, plus Ready to Assign.
    """
    today = clock.today()
    plan_id = plan.id
    m = parse_month(month)
    ledger = Ledger.load(db, plan_id)

    groups = (
        db.query(CategoryGroup)
        .filter(CategoryGroup.plan_id == plan_id)
        .order_by(CategoryGroup.sort_order)
        .all()
    )
    cats = (
        db.query(Category).filter(Category.plan_id == plan_id).order_by(Category.sort_order).all()
    )
    targets = _targets_by_category(db, [str(c.id) for c in cats])
    cats_by_group: dict[str, list[Category]] = {}
    for cat in cats:
        cats_by_group.setdefault(str(cat.group_id), []).append(cat)

    def group_response(group: CategoryGroup) -> BudgetGroupResponse:
        categories = [
            _category_response(
                cat,
                ledger.category(str(cat.id), m),
                targets.get(str(cat.id)),
                today,
                plan.currency,
            )
            for cat in cats_by_group.get(str(group.id), [])
        ]
        return BudgetGroupResponse(
            id=uuid.UUID(group.id),
            name=group.name,
            sort_order=group.sort_order,
            is_hidden=group.is_hidden,
            available=sum(c.available for c in categories if not c.is_hidden),
            categories=categories,
        )

    group_responses = [group_response(group) for group in groups]

    return BudgetResponse(month=month, tbb=ledger.ready_to_assign(m), groups=group_responses)


# ── PATCH /budget/{category_id}?month= ───────────────────────────────────────


@router.patch("/{category_id}", response_model=BudgetCategoryResponse)
def set_assignment(
    category_id: uuid.UUID,
    body: AssignRequest,
    month: str = Depends(_month_param),
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> BudgetCategoryResponse:
    """Set (replace) the assigned amount for a category in a month."""
    plan_id = plan.id
    m = parse_month(month)
    cat = _get_category_or_404(db, str(category_id), plan_id)

    assignment_row(db, plan_id, str(category_id), m).assigned = body.assigned
    db.commit()

    ledger = Ledger.load(db, plan_id)
    target = db.query(CategoryTarget).filter(CategoryTarget.category_id == str(category_id)).first()
    return _category_response(
        cat, ledger.category(str(category_id), m), target, clock.today(), plan.currency
    )


# ── POST /budget/move ─────────────────────────────────────────────────────────


@router.post("/move", response_model=dict)
def move_money(
    body: MoveMoneyRequest,
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> dict:
    """
    Move money from one category to another within the same month:
    decrements Assigned on the source and increments it on the destination.
    The source must have at least ``amount`` Available.
    """
    plan_id = plan.id

    if str(body.from_category_id) == str(body.to_category_id):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Source and destination cannot be the same",
        )
    try:
        m = parse_month(body.month)
    except (ValueError, IndexError):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="month must be YYYY-MM"
        )

    for cat_id in (body.from_category_id, body.to_category_id):
        _get_category_or_404(db, str(cat_id), plan_id)

    from_available = Ledger.load(db, plan_id).category(str(body.from_category_id), m).available
    if from_available < body.amount:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=(
                f"Insufficient available funds: {from_available} minor units available, "
                f"{body.amount} minor units requested"
            ),
        )

    assignment_row(db, plan_id, str(body.from_category_id), m).assigned -= body.amount
    assignment_row(db, plan_id, str(body.to_category_id), m).assigned += body.amount
    db.commit()

    return {
        "from_category_id": str(body.from_category_id),
        "to_category_id": str(body.to_category_id),
        "amount": body.amount,
        "month": body.month,
    }


# ── GET /budget/tbb?month= ────────────────────────────────────────────────────


@router.get("/tbb", response_model=TBBResponse)
def get_tbb(
    month: str = Depends(_month_param),
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> TBBResponse:
    """Ready to Assign for a month."""
    ledger = Ledger.load(db, plan.id)
    return TBBResponse(month=month, tbb=ledger.ready_to_assign(parse_month(month)))


# ── GET /budget/underfunded?month= ────────────────────────────────────────────


def _underfunded(
    db: Session, plan_id: str, m: date, ledger: Ledger, today: date, currency: str
) -> list[tuple[Category, CategoryTarget, int, int, int]]:
    """Visible categories with a target whose Available is short of it.

    Returns (category, target, available, required_this_month, shortfall).
    """
    cats = (
        db.query(Category).filter(Category.plan_id == plan_id, Category.is_hidden.is_(False)).all()
    )
    targets = _targets_by_category(db, [str(c.id) for c in cats])
    result = []
    for cat in cats:
        target = targets.get(str(cat.id))
        if target is None:
            continue
        cm = ledger.category(str(cat.id), m)
        req = required_this_month(target, cm, today, currency)
        if req is None or req <= 0:
            continue
        shortfall = req - cm.available
        if shortfall > 0:
            result.append((cat, target, cm.available, req, shortfall))
    return result


@router.get("/underfunded", response_model=list[UnderfundedCategoryResponse])
def list_underfunded(
    month: str = Depends(_month_param),
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> list[UnderfundedCategoryResponse]:
    """Return categories where available < required_this_month."""
    plan_id = plan.id
    ledger = Ledger.load(db, plan_id)
    return [
        UnderfundedCategoryResponse(
            id=uuid.UUID(cat.id),
            name=cat.name,
            available=available,
            required_this_month=req,
            shortfall=shortfall,
        )
        for cat, _, available, req, shortfall in _underfunded(
            db, plan_id, parse_month(month), ledger, clock.today(), plan.currency
        )
    ]


# ── POST /budget/auto-assign?month= ──────────────────────────────────────────


@router.post("/auto-assign", response_model=AutoAssignResponse)
def auto_assign(
    strategy: AutoAssignStrategy = Query(
        AutoAssignStrategy.underfunded,
        description="Assignment strategy to apply",
    ),
    month: str = Depends(_month_param),
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> AutoAssignResponse:
    """
    Bulk-assign categories for a month using one of five strategies:

    - **underfunded**          Fill categories behind their targets.
                               Respects target-type priority order and stops
                               when Ready to Assign reaches zero.
    - **assigned_last_month**  Mirror each category's assigned amount from
                               the previous calendar month.
    - **spent_last_month**     Assign what was actually spent last month
                               (net spending: the negative of Activity).
    - **avg_assigned**         3-month average of past assigned amounts
                               (non-zero months only, ceiling-rounded).
    - **avg_spent**            3-month average of past net spending
                               (months with spending only, ceiling-rounded).

    Historical strategies do **not** clamp to Ready to Assign, which may go negative.
    """
    plan_id = plan.id
    today = clock.today()
    m = parse_month(month)
    ledger = Ledger.load(db, plan_id)

    assignments_made = 0
    total_assigned = 0  # minor units — net delta
    still_underfunded: list[uuid.UUID] = []

    if strategy == AutoAssignStrategy.underfunded:
        rta = ledger.ready_to_assign(m)
        if rta <= 0:
            return AutoAssignResponse(
                month=month,
                strategy=strategy,
                assignments_made=0,
                total_assigned=0,
                still_underfunded=[],
            )

        candidates = _underfunded(db, plan_id, m, ledger, today, plan.currency)

        # Priority: dated yearly/custom targets (closest deadline first), then
        # monthly set-aside, monthly refill / balance, weekly, everything else.
        def priority_key(item: tuple) -> tuple:
            target: CategoryTarget = item[1]
            freq, behavior = target.frequency, target.behavior
            if freq in ("yearly", "custom") and target.target_date:
                try:
                    d = datetime.strptime(str(target.target_date), "%Y-%m-%d").date()
                    days_away = (d - today).days
                except (ValueError, TypeError):
                    days_away = 9999
                return (0, days_away)
            if freq == "monthly" and behavior == "set_aside":
                return (1, 0)
            if freq == "monthly" and behavior in ("refill", "balance"):
                return (2, 0)
            if freq == "weekly":
                return (3, 0)
            return (4, 0)

        candidates.sort(key=priority_key)

        for cat, _, _, _, shortfall in candidates:
            if rta <= 0:
                still_underfunded.append(uuid.UUID(cat.id))
                continue
            to_assign = min(shortfall, rta)
            assignment_row(db, plan_id, str(cat.id), m).assigned += to_assign
            rta -= to_assign
            total_assigned += to_assign
            assignments_made += 1
            if to_assign < shortfall:
                still_underfunded.append(uuid.UUID(cat.id))

    else:
        prev1 = _prev_month(m)
        hist_months = [prev1, _prev_month(prev1), _prev_month(_prev_month(prev1))]
        cats = (
            db.query(Category)
            .filter(Category.plan_id == plan_id, Category.is_hidden.is_(False))
            .all()
        )

        for cat in cats:
            cid = str(cat.id)
            history = [ledger.category(cid, hm) for hm in hist_months]
            # Spending is the negative of Activity; net income counts as no spending.
            spent = [max(0, -cm.activity) for cm in history]

            if strategy == AutoAssignStrategy.assigned_last_month:
                proposed = history[0].assigned
            elif strategy == AutoAssignStrategy.spent_last_month:
                proposed = spent[0]
            elif strategy == AutoAssignStrategy.avg_assigned:
                vals = [cm.assigned for cm in history if cm.assigned > 0]
                proposed = round_up(math.ceil(sum(vals) / len(vals)), plan.currency) if vals else 0
            elif strategy == AutoAssignStrategy.avg_spent:
                vals = [s for s in spent if s > 0]
                proposed = round_up(math.ceil(sum(vals) / len(vals)), plan.currency) if vals else 0
            else:
                continue  # unreachable

            old_assigned = ledger.category(cid, m).assigned
            if proposed == old_assigned:
                continue
            assignment_row(db, plan_id, cid, m).assigned = proposed
            total_assigned += proposed - old_assigned
            assignments_made += 1

    db.commit()

    return AutoAssignResponse(
        month=month,
        strategy=strategy,
        assignments_made=assignments_made,
        total_assigned=total_assigned,
        still_underfunded=still_underfunded,
    )
