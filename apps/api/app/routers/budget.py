# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""
Budget router: the month view, assign, move money, cover overspending,
Recent moves with undo and redo, Ready to Assign, underfunded categories and
auto-assign.

Every figure comes from ``app.services.budget_engine.Ledger``. Assigned is
the only figure stored, and every change to it goes through
``app.services.budget_changes`` so it lands in the history.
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
from sqlalchemy import func, or_, tuple_
from sqlalchemy.orm import Session

from app.core import clock
from app.core.database import get_db
from app.core.deps import CurrentPlan, get_current_plan
from app.core.money import round_up
from app.models.budget_change import BudgetChange, BudgetMove
from app.models.category import Category, CategoryGroup
from app.models.income_source import IncomeSource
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
    Ledger,
    assignment_row,
    parse_month,
)
from app.services.budget_logic import (
    Need,
    category_progress,
)
from app.services.needs import Needs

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


def _category_response(cat: Category, needs: Needs) -> BudgetCategoryResponse:
    cid = str(cat.id)
    cm = needs.ledger.category(cid, needs.month)
    target = needs.targets.get(cid)
    need = needs.of(cid)
    snoozed = needs.snoozed(cid)
    # Null when there's nothing it was asked to have. A snoozed target asks for
    # nothing this month.
    asked = snoozed or need.has_target or need.total > 0
    required = need.total if asked else None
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
        overfunded=needs.overfunded(cid),
        repeats_due=needs.repeats_due(cid),
        cost_per_month=needs.cost_per_month(cid),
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


# How many categories Everyday Spendings shows.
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
    plan_id = plan.id
    m = parse_month(month)
    ledger = Ledger.load(db, plan_id)
    needs = Needs(db, plan_id, m, plan.currency, ledger)

    groups = (
        db.query(CategoryGroup)
        .filter(CategoryGroup.plan_id == plan_id)
        .order_by(CategoryGroup.sort_order)
        .all()
    )
    cats = (
        db.query(Category).filter(Category.plan_id == plan_id).order_by(Category.sort_order).all()
    )
    cats_by_group: dict[str, list[Category]] = {}
    for cat in cats:
        cats_by_group.setdefault(str(cat.group_id), []).append(cat)

    def group_response(group: CategoryGroup) -> BudgetGroupResponse:
        categories = [
            _category_response(cat, needs) for cat in cats_by_group.get(str(group.id), [])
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
        cost = needs.cost_per_month(str(cat.id))
        if cost is None or cat.is_hidden or str(cat.group_id) in hidden_groups:
            continue
        cost_to_be_me += cost
        targets_this_month += needs.target_ask(str(cat.id))

    income = (
        db.query(func.sum(IncomeSource.amount)).filter(IncomeSource.plan_id == plan_id).scalar()
    )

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
        income_left_over=int(income) - cost_to_be_me if income else None,
        targets_this_month=targets_this_month,
        needed_this_month=sum(c.required_this_month or 0 for c in listed if c.available >= 0),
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
    response = _category_response(cat, Needs(db, plan_id, m, plan.currency, ledger))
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
    """Assign, move or cover, as one change.

    - **assign**: every move has Ready to Assign on one side. Assigning may
      take Ready to Assign below zero.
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
    """Recent moves, newest first. Undone changes are left out.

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
    """Take a change back. Its moves leave Recent moves."""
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
    """Make an undone change again."""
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


def _underfunded(db: Session, plan_id: str, needs: Needs) -> list[tuple[Category, Need]]:
    """The categories the Plan shows that need money, in its order."""
    cats = (
        db.query(Category)
        .join(CategoryGroup, Category.group_id == CategoryGroup.id)
        .filter(
            Category.plan_id == plan_id,
            Category.is_hidden.is_(False),
            CategoryGroup.is_hidden.is_(False),
        )
        .order_by(CategoryGroup.sort_order, Category.sort_order)
        .all()
    )
    found = [(cat, needs.of(str(cat.id))) for cat in cats]
    return [(cat, need) for cat, need in found if need.total > 0]


@router.get("/underfunded", response_model=list[UnderfundedCategoryResponse])
def list_underfunded(
    month: str = Depends(_month_param),
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> list[UnderfundedCategoryResponse]:
    """The categories that need money: overspent, short of their target, or
    short of what repeats this month."""
    m = parse_month(month)
    ledger = Ledger.load(db, plan.id)
    needs = Needs(db, plan.id, m, plan.currency, ledger)
    return [
        UnderfundedCategoryResponse(
            id=uuid.UUID(cat.id),
            name=cat.name,
            available=ledger.category(str(cat.id), m).available,
            required_this_month=need.total,
            shortfall=need.total,
        )
        for cat, need in _underfunded(db, plan.id, needs)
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

    - **underfunded**          What the Plan says is needed: overspent
                               categories, then what's needed by a day this
                               month (targets and repeats), then by the end
                               of it, then what later months are saving for.
                               The soonest goes first, then the Plan's order.
                               Stops when Ready to Assign reaches zero.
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
    m = parse_month(month)
    ledger = Ledger.load(db, plan_id)

    moves: list[Move] = []
    assignments_made = 0
    total_assigned = 0  # minor units — net delta
    still_underfunded: list[uuid.UUID] = []

    if strategy == AutoAssignStrategy.underfunded:
        rta = max(0, ledger.ready_to_assign(m))
        short = _underfunded(db, plan_id, Needs(db, plan_id, m, plan.currency, ledger))
        # Sorting keeps the Plan's order between those needed at the same time.
        steps = sorted(
            ((rank, str(cat.id), amount) for cat, need in short for rank, amount in need.steps),
            key=lambda step: step[0],
        )
        given: dict[str, int] = defaultdict(int)
        for _, cid, amount in steps:
            part = min(amount, rta)
            given[cid] += part
            rta -= part
        moves = [Move(None, cid, amount) for cid, amount in given.items() if amount > 0]
        assignments_made = len(moves)
        total_assigned = sum(given.values())
        still_underfunded = [
            uuid.UUID(cat.id) for cat, need in short if given[str(cat.id)] < need.total
        ]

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
