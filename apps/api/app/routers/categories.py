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
Categories router — groups and categories CRUD + category targets.

Registered in main.py as:
  app.include_router(categories.router,        prefix="/categories",      ...)
  app.include_router(categories.groups_router, prefix="/category-groups", ...)
"""

from __future__ import annotations

import logging
from datetime import UTC, datetime
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import CurrentPlan, get_current_plan
from app.models.budget import BudgetMonth
from app.models.category import Category, CategoryGroup
from app.models.category_snooze import CategorySnooze
from app.models.target import CategoryTarget
from app.schemas.categories import (
    CategoryCreate,
    CategoryGroupCreate,
    CategoryGroupResponse,
    CategoryGroupUpdate,
    CategoryGroupWithCategories,
    CategoryLayout,
    CategoryResponse,
    CategoryTargetResponse,
    CategoryTargetUpsert,
    CategoryUpdate,
)
from app.schemas.errors import ErrorDetail
from app.services import category_admin, review
from app.services.budget_engine import parse_month
from app.services.categorization.kinds import kind_named

logger = logging.getLogger(__name__)

MONTH = r"^\d{4}-(0[1-9]|1[0-2])$"

# Refusals the app answers with a choice: where a group's categories go, which
# category takes a deleted one's history, or that only a target can snooze.
CONFLICT: dict[int | str, dict[str, object]] = {
    409: {"model": ErrorDetail, "description": "Needs a choice first"}
}

router = APIRouter()  # /categories
groups_router = APIRouter()  # /category-groups


# ══════════════════════════════════════════════════════════════════════════════
# Category Groups
# ══════════════════════════════════════════════════════════════════════════════


def _get_group_or_404(db: Session, group_id: str, plan_id: str) -> CategoryGroup:
    g = (
        db.query(CategoryGroup)
        .filter(CategoryGroup.id == group_id, CategoryGroup.plan_id == plan_id)
        .first()
    )
    if g is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Category group not found"
        )
    return g


@groups_router.get("", response_model=list[CategoryGroupWithCategories])
def list_groups(
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> list[CategoryGroup]:
    return (
        db.query(CategoryGroup)
        .filter(CategoryGroup.plan_id == plan.id)
        .order_by(CategoryGroup.sort_order)
        .all()
    )


@groups_router.post("", response_model=CategoryGroupResponse, status_code=status.HTTP_201_CREATED)
def create_group(
    body: CategoryGroupCreate,
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> CategoryGroup:
    # Default sort_order: append after existing groups
    if body.sort_order is None:
        max_order = db.query(CategoryGroup).filter(CategoryGroup.plan_id == plan.id).count()
        sort_order = max_order
    else:
        sort_order = body.sort_order

    group = CategoryGroup(
        plan_id=plan.id,
        name=body.name,
        sort_order=sort_order,
    )
    db.add(group)
    db.commit()
    db.refresh(group)
    return group


@groups_router.patch("/{group_id}", response_model=CategoryGroupResponse)
def update_group(
    group_id: UUID,
    body: CategoryGroupUpdate,
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> CategoryGroup:
    group = _get_group_or_404(db, str(group_id), plan.id)
    if body.name is not None:
        group.name = body.name
    if body.sort_order is not None:
        group.sort_order = body.sort_order
    if body.is_hidden is not None:
        group.is_hidden = body.is_hidden
    group.updated_at = datetime.now(UTC)
    db.commit()
    db.refresh(group)
    return group


@groups_router.delete("/{group_id}", status_code=status.HTTP_204_NO_CONTENT, responses=CONFLICT)
def delete_group(
    group_id: UUID,
    move_to: UUID | None = Query(
        default=None, description="The group that takes this group's categories"
    ),
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> None:
    """Delete a group. A group with categories needs `move_to`: its
    categories move there, so none is lost. 409 without it."""
    group = _get_group_or_404(db, str(group_id), plan.id)
    has_categories = (
        db.query(Category.id)
        .filter(Category.group_id == str(group_id), Category.plan_id == plan.id)
        .first()
    ) is not None
    if has_categories:
        if move_to is None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Choose a group for this group's categories",
            )
        if move_to == group_id:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="A group can't take its own categories",
            )
        into = _get_group_or_404(db, str(move_to), plan.id)
        category_admin.move_categories(db, plan.id, group, into)

    db.delete(group)
    db.commit()


@groups_router.patch("/{group_id}/sort", response_model=CategoryGroupResponse)
def sort_group(
    group_id: UUID,
    sort_order: int,
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> CategoryGroup:
    group = _get_group_or_404(db, str(group_id), plan.id)
    group.sort_order = sort_order
    group.updated_at = datetime.now(UTC)
    db.commit()
    db.refresh(group)
    return group


# ══════════════════════════════════════════════════════════════════════════════
# Categories
# ══════════════════════════════════════════════════════════════════════════════


def _get_category_or_404(db: Session, category_id: str, plan_id: str) -> Category:
    c = db.query(Category).filter(Category.id == category_id, Category.plan_id == plan_id).first()
    if c is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Category not found")
    return c


def _name_kind(db: Session, cat: Category) -> None:
    """Give a category of the user's own its kind when its name says what it's
    for, so its merchants are filed there. One that has a kind keeps it."""
    kind = kind_named(cat.name)
    if cat.kind is not None or kind is None:
        return
    taken = db.query(Category.id).filter(Category.plan_id == cat.plan_id, Category.kind == kind)
    if taken.first() is not None:
        return
    cat.kind = kind
    db.flush()
    review.predict_all(db, str(cat.plan_id))


@router.get("", response_model=list[CategoryGroupWithCategories])
def list_categories(
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> list[CategoryGroup]:
    """Return all category groups with their nested categories."""
    return (
        db.query(CategoryGroup)
        .filter(CategoryGroup.plan_id == plan.id)
        .order_by(CategoryGroup.sort_order)
        .all()
    )


@router.post("", response_model=CategoryResponse, status_code=status.HTTP_201_CREATED)
def create_category(
    body: CategoryCreate,
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> Category:
    # Verify the group belongs to this user
    _get_group_or_404(db, str(body.group_id), plan.id)

    if body.sort_order is None:
        existing_count = (
            db.query(Category)
            .filter(
                Category.group_id == str(body.group_id),
                Category.plan_id == plan.id,
            )
            .count()
        )
        sort_order = existing_count
    else:
        sort_order = body.sort_order

    cat = Category(
        plan_id=plan.id,
        group_id=str(body.group_id),
        name=body.name,
        emoji=body.emoji or None,
        sort_order=sort_order,
    )
    db.add(cat)
    _name_kind(db, cat)
    db.commit()
    db.refresh(cat)
    return cat


@router.patch("/{category_id}", response_model=CategoryResponse)
def update_category(
    category_id: UUID,
    body: CategoryUpdate,
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> Category:
    cat = _get_category_or_404(db, str(category_id), plan.id)
    if body.name is not None:
        cat.name = body.name
        _name_kind(db, cat)
    if "emoji" in body.model_fields_set:
        cat.emoji = body.emoji or None
    if body.group_id is not None:
        _get_group_or_404(db, str(body.group_id), plan.id)
        cat.group_id = str(body.group_id)
    if body.sort_order is not None:
        cat.sort_order = body.sort_order
    if body.is_hidden is not None:
        cat.is_hidden = body.is_hidden
    cat.updated_at = datetime.now(UTC)
    db.commit()
    db.refresh(cat)
    return cat


@router.delete("/{category_id}", status_code=status.HTTP_204_NO_CONTENT, responses=CONFLICT)
def delete_category(
    category_id: UUID,
    merge_into: UUID | None = Query(
        default=None, description="The category that takes this one's money and transactions"
    ),
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> None:
    """Delete a category. One that ever had a transaction or money
    needs `merge_into`: that category takes its transactions and every
    month's Assigned, so no figure changes. 409 without it."""
    cat = _get_category_or_404(db, str(category_id), plan.id)
    if merge_into is not None:
        if merge_into == category_id:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="A category can't merge into itself",
            )
        into = _get_category_or_404(db, str(merge_into), plan.id)
        category_admin.merge(db, plan.id, cat, into)
    elif category_admin.has_history(db, plan.id, str(category_id)):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Choose a category to take this one's money and transactions",
        )
    else:
        # Rows left at zero (an assignment undone) would block the delete.
        db.query(BudgetMonth).filter(
            BudgetMonth.plan_id == plan.id, BudgetMonth.category_id == str(category_id)
        ).delete(synchronize_session=False)

    db.delete(cat)
    db.commit()


@router.put("/order", status_code=status.HTTP_204_NO_CONTENT)
def set_order(
    body: CategoryLayout,
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> None:
    """Order every group and category at once (Reorder)."""
    try:
        category_admin.set_layout(
            db,
            plan.id,
            [(str(g.id), [str(c) for c in g.category_ids]) for g in body.groups],
        )
    except category_admin.LayoutError:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="List every group and category once",
        ) from None
    db.commit()


@router.put("/{category_id}/snooze", status_code=status.HTTP_204_NO_CONTENT, responses=CONFLICT)
def snooze(
    category_id: UUID,
    month: str = Query(pattern=MONTH),
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> Response:
    """Snooze the category's target for a month: it asks for nothing."""
    _get_category_or_404(db, str(category_id), plan.id)
    if db.query(CategoryTarget.id).filter_by(category_id=str(category_id)).first() is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail="Only a target can be snoozed"
        )
    m = parse_month(month)
    exists = db.query(CategorySnooze.id).filter_by(category_id=str(category_id), month=m).first()
    if exists is None:
        db.add(CategorySnooze(plan_id=plan.id, category_id=str(category_id), month=m))
        db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete("/{category_id}/snooze", status_code=status.HTTP_204_NO_CONTENT)
def wake(
    category_id: UUID,
    month: str = Query(pattern=MONTH),
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> Response:
    """End a snooze: the target asks for its money again that month."""
    _get_category_or_404(db, str(category_id), plan.id)
    db.query(CategorySnooze).filter_by(
        category_id=str(category_id), month=parse_month(month)
    ).delete(synchronize_session=False)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.patch("/{category_id}/sort", response_model=CategoryResponse)
def sort_category(
    category_id: UUID,
    sort_order: int,
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> Category:
    cat = _get_category_or_404(db, str(category_id), plan.id)
    cat.sort_order = sort_order
    cat.updated_at = datetime.now(UTC)
    db.commit()
    db.refresh(cat)
    return cat


# ══════════════════════════════════════════════════════════════════════════════
# Category Targets
# ══════════════════════════════════════════════════════════════════════════════


@router.get("/{category_id}/target", response_model=CategoryTargetResponse | None)
def get_target(
    category_id: UUID,
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> CategoryTarget | None:
    _get_category_or_404(db, str(category_id), plan.id)
    return db.query(CategoryTarget).filter(CategoryTarget.category_id == str(category_id)).first()


@router.put("/{category_id}/target", response_model=CategoryTargetResponse)
def upsert_target(
    category_id: UUID,
    body: CategoryTargetUpsert,
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> CategoryTarget:
    _get_category_or_404(db, str(category_id), plan.id)

    target = db.query(CategoryTarget).filter(CategoryTarget.category_id == str(category_id)).first()
    if target is None:
        target = CategoryTarget(category_id=str(category_id))
        db.add(target)

    target.frequency = body.frequency
    target.behavior = body.behavior
    target.target_amount = body.target_amount
    target.day_of_week = body.day_of_week
    target.day_of_month = body.day_of_month
    target.target_date = body.target_date
    target.repeats = body.repeats
    target.reason = body.reason

    db.commit()
    db.refresh(target)
    return target


@router.delete("/{category_id}/target", status_code=status.HTTP_204_NO_CONTENT)
def delete_target(
    category_id: UUID,
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> None:
    _get_category_or_404(db, str(category_id), plan.id)
    target = db.query(CategoryTarget).filter(CategoryTarget.category_id == str(category_id)).first()
    if target:
        db.delete(target)
        db.commit()
