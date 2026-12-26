# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Income sources: what a plan expects to receive each month."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import CurrentPlan, get_current_plan
from app.models.income_source import IncomeSource
from app.schemas.income import IncomeRequest, IncomeResponse, IncomeSourceResponse

router = APIRouter()  # /plans/{plan_id}/income


def _income(db: Session, plan_id: str) -> IncomeResponse:
    sources = (
        db.query(IncomeSource)
        .filter(IncomeSource.plan_id == plan_id)
        .order_by(IncomeSource.sort_order)
        .all()
    )
    return IncomeResponse(
        sources=[IncomeSourceResponse.model_validate(s) for s in sources],
        total=sum(s.amount for s in sources),
    )


@router.get("", response_model=IncomeResponse)
def get_income(
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> IncomeResponse:
    return _income(db, plan.id)


@router.put("", response_model=IncomeResponse)
def set_income(
    body: IncomeRequest,
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> IncomeResponse:
    """Replace the plan's income sources with the list sent, in its order."""
    db.query(IncomeSource).filter(IncomeSource.plan_id == plan.id).delete(synchronize_session=False)
    for order, source in enumerate(body.sources):
        db.add(
            IncomeSource(plan_id=plan.id, name=source.name, amount=source.amount, sort_order=order)
        )
    db.commit()
    return _income(db, plan.id)
