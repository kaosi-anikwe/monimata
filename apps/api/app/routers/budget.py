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
Budget router: the month view, assign, move money, cover overspending,
Recent moves with undo and redo, Ready to Assign, underfunded categories and
auto-assign.

Every figure comes from ``app.services.budget_engine.Ledger``. Assigned is
the only figure stored, and every change to it goes through
``app.services.budget_changes`` so it lands in the history (Q100).
"""

from __future__ import annotations

import base64
import logging
import math
import uuid
from collections import defaultdict
from dataclasses import asdict
from datetime import date, datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_, tuple_
from sqlalchemy.orm import Session

from app.core import clock
from app.core.database import get_db
from app.core.deps import CurrentPlan, get_current_plan
from app.core.money import round_up
from app.models.budget_change import BudgetChange, BudgetMove
from app.models.category import Category, CategoryGroup
from app.models.category_snooze import CategorySnooze
from app.models.target import CategoryTarget
from app.schemas.budget import (
    AssignRequest,
    AssignResponse,
    AutoAssignResponse,
    AutoAssignStrategy,
    BudgetCategoryResponse,
    BudgetChangeRequest,
    BudgetChangeResponse,
    BudgetGroupResponse,
    BudgetMoveResponse,
    BudgetMovesPage,
    BudgetResponse,
    CategoryProgress,
    CategoryRef,
    EverydaySpending,
    TBBResponse,
    UnderfundedCategoryResponse,
)
from app.services.budget_changes import Move, record, redo, undo
from app.services.budget_engine import (
    CategoryMonth,
    Ledger,
    assignment_row,
    parse_month,
)
from app.services.budget_logic import (
    category_progress,
    monthly_equivalent,
    required_this_month,
    target_ask,
)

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


def _snoozed(db: Session, plan_id: str, m: date) -> set[str]:
    """The categories whose targets are snoozed in month ``m`` (Q116)."""
    rows = (
        db.query(CategorySnooze.category_id)
        .filter(CategorySnooze.plan_id == plan_id, CategorySnooze.month == m)
        .all()
    )
    return {str(r.category_id) for r in rows}


def _category_response(
    cat: Category,
    cm: CategoryMonth,
    target: CategoryTarget | None,
    today: date,
    currency: str,
    snoozed: bool = False,
) -> BudgetCategoryResponse:
    # A snoozed target asks for nothing this month.
    snoozed = snoozed and target is not None
    required = 0 if snoozed else required_this_month(target, cm, today, currency)
    overfunded = (
        target is not None
        and not snoozed
        and cm.assigned > target_ask(target, cm.carried_over, today, currency)
    )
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
        snoozed=snoozed,
        overfunded=overfunded,
        cost_per_month=monthly_equivalent(target, today, currency) if target else None,
    )


def _get_category_or_404(db: Session, category_id: str, plan_id: str) -> Category:
    cat = db.query(Category).filter(Category.id == category_id, Category.plan_id == plan_id).first()
    if cat is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=f"Category {category_id} not found"
        )
    return cat


# ── GET /budget?month= ────────────────────────────────────────────────────────


def _moves_by_category(db: Session, plan_id: str, m: date) -> dict[str, int]:
    """How many moves each category had in a month, leaving out undone ones."""
    rows = (
        db.query(BudgetMove.from_category_id, BudgetMove.to_category_id)
        .join(BudgetChange, BudgetMove.change_id == BudgetChange.id)
        .filter(
            BudgetChange.plan_id == plan_id,
            BudgetChange.undone_at.is_(None),
            BudgetChange.month == m,
        )
        .all()
    )
    counts: defaultdict[str, int] = defaultdict(int)
    for source, target in rows:
        for cid in (source, target):
            if cid is not None:
                counts[str(cid)] += 1
    return counts


# How many categories Everyday Spendings shows (Q124).
EVERYDAY_COUNT = 5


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
    snoozed = _snoozed(db, plan_id, m)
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
                str(cat.id) in snoozed,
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
    moves = _moves_by_category(db, plan_id, m)
    for g in group_responses:
        for c in g.categories:
            c.moves = moves.get(str(c.id), 0)

    hidden_groups = {str(g.id) for g in groups if g.is_hidden}
    cost_to_be_me = 0
    targets_this_month = 0
    for cat in cats:
        target = targets.get(str(cat.id))
        if target is None or cat.is_hidden or str(cat.group_id) in hidden_groups:
            continue
        cost_to_be_me += monthly_equivalent(target, today, plan.currency)
        if str(cat.id) not in snoozed:
            carried = ledger.category(str(cat.id), m).carried_over
            targets_this_month += target_ask(target, carried, today, plan.currency)

    shown = [
        c
        for g in group_responses
        if not g.is_hidden
        for c in g.categories
        if not c.is_hidden and c.activity < 0
    ]
    everyday = sorted(shown, key=lambda c: c.activity)[:EVERYDAY_COUNT]
    listed = [
        c for g in group_responses if not g.is_hidden for c in g.categories if not c.is_hidden
    ]

    return BudgetResponse(
        month=month,
        tbb=ledger.ready_to_assign(m),
        groups=group_responses,
        cost_to_be_me=cost_to_be_me,
        targets_this_month=targets_this_month,
        needed_this_month=sum(c.required_this_month or 0 for c in listed),
        everyday=EverydaySpending(
            category_ids=[c.id for c in everyday],
            available=sum(c.available for c in everyday),
        ),
    )


# ── PATCH /budget/{category_id}?month= ───────────────────────────────────────


@router.patch("/{category_id}", response_model=AssignResponse)
def set_assignment(
    category_id: uuid.UUID,
    body: AssignRequest,
    month: str = Depends(_month_param),
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> AssignResponse:
    """Set a category's Assigned for a month. The difference moves from or to
    Ready to Assign, as one change."""
    plan_id = plan.id
    m = parse_month(month)
    cat = _get_category_or_404(db, str(category_id), plan_id)

    delta = body.assigned - assignment_row(db, plan_id, str(category_id), m).assigned
    change = record(db, plan_id, plan.user_id, "assign", m, [Move(None, str(category_id), delta)])
    db.commit()

    ledger = Ledger.load(db, plan_id)
    target = db.query(CategoryTarget).filter(CategoryTarget.category_id == str(category_id)).first()
    response = _category_response(
        cat,
        ledger.category(str(category_id), m),
        target,
        clock.today(),
        plan.currency,
        str(category_id) in _snoozed(db, plan_id, m),
    )
    return AssignResponse(
        **response.model_dump(), change_id=uuid.UUID(change.id) if change else None
    )


# ── Changes: assign, move, cover; Recent moves; undo and redo ────────────────


def _names(db: Session, plan_id: str) -> dict[str, CategoryRef]:
    """Every category of the plan, hidden ones included, for history rows."""
    cats = db.query(Category).filter(Category.plan_id == plan_id).all()
    return {str(c.id): CategoryRef(id=uuid.UUID(c.id), name=c.name, emoji=c.emoji) for c in cats}


def _move_response(
    move: BudgetMove, change: BudgetChange, names: dict[str, CategoryRef]
) -> BudgetMoveResponse:
    return BudgetMoveResponse(
        id=uuid.UUID(move.id),
        change_id=uuid.UUID(change.id),
        kind=change.kind,  # type: ignore[arg-type]
        month=change.month.strftime("%Y-%m"),
        from_category=names.get(move.from_category_id) if move.from_category_id else None,
        to_category=names.get(move.to_category_id) if move.to_category_id else None,
        amount=move.amount,
        created_at=change.created_at,
    )


def _change_response(change: BudgetChange, names: dict[str, CategoryRef]) -> BudgetChangeResponse:
    return BudgetChangeResponse(
        id=uuid.UUID(change.id),
        kind=change.kind,  # type: ignore[arg-type]
        month=change.month.strftime("%Y-%m"),
        created_at=change.created_at,
        undone=change.undone_at is not None,
        moves=[_move_response(m, change, names) for m in change.moves],
    )


def _refuse(detail: str) -> HTTPException:
    return HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=detail)


@router.post("/changes", response_model=BudgetChangeResponse, status_code=status.HTTP_201_CREATED)
def make_change(
    body: BudgetChangeRequest,
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> BudgetChangeResponse:
    """Assign, move or cover, as one change (Q101-Q103).

    - **assign**: every move has Ready to Assign on one side. Assigning may
      take Ready to Assign below zero (Q102).
    - **move**: every move is between two categories.
    - **cover**: every move goes to the same category, from Ready to Assign
      or other categories.

    Money taken from a category can't be more than its Available.
    """
    m = parse_month(body.month)
    names = _names(db, plan.id)
    moves = [
        Move(
            str(mv.from_category_id) if mv.from_category_id else None,
            str(mv.to_category_id) if mv.to_category_id else None,
            mv.amount,
        )
        for mv in body.moves
    ]

    for mv in moves:
        for cid in (mv.from_category_id, mv.to_category_id):
            if cid is not None and cid not in names:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND, detail=f"Category {cid} not found"
                )
        if mv.from_category_id == mv.to_category_id:
            raise _refuse("A move needs two different places")
        between = mv.from_category_id is not None and mv.to_category_id is not None
        if body.kind == "assign" and between:
            raise _refuse("An assignment is from or to Ready to Assign")
        if body.kind == "move" and not between:
            raise _refuse("A move is between two categories")
    if body.kind == "cover" and (
        len({mv.to_category_id for mv in moves}) != 1 or moves[0].to_category_id is None
    ):
        raise _refuse("Covering moves money to one category")

    taken: dict[str, int] = defaultdict(int)
    for mv in moves:
        if mv.from_category_id is not None:
            taken[mv.from_category_id] += mv.amount
    if taken:
        ledger = Ledger.load(db, plan.id)
        for cid, amount in taken.items():
            available = ledger.category(cid, m).available
            if amount > available:
                raise _refuse(f"{names[cid].name} has {available} available, not {amount}")

    change = record(db, plan.id, plan.user_id, body.kind, m, moves)
    assert change is not None  # every move is positive
    db.commit()
    db.refresh(change)
    return _change_response(change, names)


def _cursor(created_at: datetime, move_id: str) -> str:
    return base64.urlsafe_b64encode(f"{created_at.isoformat()}|{move_id}".encode()).decode()


@router.get("/moves", response_model=BudgetMovesPage)
def list_moves(
    kind: Literal["all", "assigned", "moved"] = Query("all"),
    category_id: uuid.UUID | None = Query(None, description="Only moves to or from it"),
    cursor: str | None = Query(None),
    limit: int = Query(50, ge=1, le=100),
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> BudgetMovesPage:
    """Recent moves, newest first (Q104). Undone changes are left out.

    ``assigned`` is money to or from Ready to Assign; ``moved`` is money
    between categories.
    """
    q = (
        db.query(BudgetMove, BudgetChange)
        .join(BudgetChange, BudgetMove.change_id == BudgetChange.id)
        .filter(BudgetChange.plan_id == plan.id, BudgetChange.undone_at.is_(None))
    )
    if kind == "assigned":
        q = q.filter(
            or_(BudgetMove.from_category_id.is_(None), BudgetMove.to_category_id.is_(None))
        )
    elif kind == "moved":
        q = q.filter(BudgetMove.from_category_id.isnot(None), BudgetMove.to_category_id.isnot(None))
    if category_id is not None:
        q = q.filter(
            or_(
                BudgetMove.from_category_id == str(category_id),
                BudgetMove.to_category_id == str(category_id),
            )
        )
    if cursor:
        try:
            at, move_id = base64.urlsafe_b64decode(cursor.encode()).decode().split("|")
            after = (datetime.fromisoformat(at), move_id)
        except (ValueError, UnicodeDecodeError):
            raise _refuse("Bad cursor")
        q = q.filter(tuple_(BudgetChange.created_at, BudgetMove.id) < after)

    rows = q.order_by(BudgetChange.created_at.desc(), BudgetMove.id.desc()).limit(limit + 1).all()
    names = _names(db, plan.id)
    page = rows[:limit]
    return BudgetMovesPage(
        moves=[_move_response(move, change, names) for move, change in page],
        next_cursor=_cursor(page[-1][1].created_at, page[-1][0].id) if len(rows) > limit else None,
    )


def _own_change(db: Session, change_id: uuid.UUID, plan: CurrentPlan) -> BudgetChange:
    change = (
        db.query(BudgetChange)
        .filter(BudgetChange.id == str(change_id), BudgetChange.plan_id == plan.id)
        .first()
    )
    if change is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Change not found")
    if change.created_by != plan.user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="Only who made a change can undo it"
        )
    return change


@router.post("/changes/{change_id}/undo", response_model=BudgetChangeResponse)
def undo_change(
    change_id: uuid.UUID,
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> BudgetChangeResponse:
    """Take a change back (Q105). Its moves leave Recent moves."""
    change = _own_change(db, change_id, plan)
    if change.undone_at is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Already undone")
    undo(db, change)
    db.commit()
    return _change_response(change, _names(db, plan.id))


@router.post("/changes/{change_id}/redo", response_model=BudgetChangeResponse)
def redo_change(
    change_id: uuid.UUID,
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> BudgetChangeResponse:
    """Make an undone change again (Q105)."""
    change = _own_change(db, change_id, plan)
    if change.undone_at is None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Not undone")
    redo(db, change)
    db.commit()
    return _change_response(change, _names(db, plan.id))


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
    snoozed = _snoozed(db, plan_id, m)
    result = []
    for cat in cats:
        target = targets.get(str(cat.id))
        if target is None or str(cat.id) in snoozed:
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

    moves: list[Move] = []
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
            moves.append(Move(None, str(cat.id), to_assign))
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
            moves.append(Move(None, cid, proposed - old_assigned))
            total_assigned += proposed - old_assigned
            assignments_made += 1

    change = record(db, plan_id, plan.user_id, "auto_assign", m, moves)
    db.commit()

    return AutoAssignResponse(
        month=month,
        change_id=uuid.UUID(change.id) if change else None,
        strategy=strategy,
        assignments_made=assignments_made,
        total_assigned=total_assigned,
        still_underfunded=still_underfunded,
    )
