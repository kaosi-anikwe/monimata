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
"""Top Priorities (Q122): the categories a member never wants to miss, first
in their Spotlight. Each member of a plan keeps their own list."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import CurrentPlan, get_current_plan
from app.models.category import Category, CategoryGroup
from app.models.top_priority import TopPriority
from app.schemas.priorities import TopPriorities

router = APIRouter()  # /plans/{plan_id}/top-priorities


def _priorities(db: Session, plan: CurrentPlan) -> TopPriorities:
    """The member's Top Priorities in the Plan's order."""
    rows = (
        db.query(Category.id)
        .join(TopPriority, TopPriority.category_id == Category.id)
        .join(CategoryGroup, CategoryGroup.id == Category.group_id)
        .filter(TopPriority.plan_id == plan.id, TopPriority.user_id == plan.user_id)
        .order_by(CategoryGroup.sort_order, Category.sort_order)
        .all()
    )
    return TopPriorities(category_ids=[row.id for row in rows])


@router.get("", response_model=TopPriorities)
def get_priorities(
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> TopPriorities:
    return _priorities(db, plan)


@router.put("", response_model=TopPriorities)
def set_priorities(
    body: TopPriorities,
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> TopPriorities:
    """Replace the member's Top Priorities."""
    wanted = {str(i) for i in body.category_ids}
    found = {
        row.id
        for row in db.query(Category.id).filter(
            Category.plan_id == plan.id, Category.id.in_(wanted)
        )
    }
    if found != wanted:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Every Top Priority must be a category in this plan",
        )
    db.query(TopPriority).filter(
        TopPriority.plan_id == plan.id, TopPriority.user_id == plan.user_id
    ).delete()
    db.add_all(
        TopPriority(plan_id=plan.id, user_id=plan.user_id, category_id=category_id)
        for category_id in wanted
    )
    db.commit()
    return _priorities(db, plan)
