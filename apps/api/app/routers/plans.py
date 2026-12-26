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
Plans router (ADR 0005): list, create, read, rename, export, start again and
delete plans, and the starter plan the onboarding questionnaire builds (``POST /plan-templates``,
before the user has an account).

Everything inside a plan lives under ``/plans/{plan_id}/…`` in the other
routers, which resolve the plan with ``get_current_plan``. Sharing one is in
``app.routers.together``.
"""

from __future__ import annotations

import logging
from datetime import UTC, datetime
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from slowapi.util import get_remote_address
from sqlalchemy import and_, func
from sqlalchemy.orm import Session, aliased

from app.core.database import get_db
from app.core.deps import (
    CurrentPlan,
    CurrentUser,
    get_current_plan,
    get_current_user,
    get_plan_of_member,
    plan_is_covered,
    require_own_access,
    require_owner,
)
from app.core.limiter import limiter
from app.models.onboarding import OnboardingAnswers
from app.models.plan import DEFAULT_PLAN_NAME, Plan, PlanMember, PlanRole
from app.models.subscription import Subscription
from app.models.user import User
from app.schemas.plans import (
    PlanCreateRequest,
    PlanMemberResponse,
    PlanResponse,
    PlanSummary,
    PlanTemplateRequest,
    PlanTemplateResponse,
    PlanUpdateRequest,
    TemplateCategoryResponse,
    TemplateGroupResponse,
)
from app.services.plan_export import transactions_csv
from app.services.plan_templates import TemplateGroup, build_template
from app.services.plans import (
    create_plan,
    delete_plan,
    fresh_start,
    has_transactions,
    is_member,
    set_currency,
)
from app.ws_manager import notify_plan, notify_user

logger = logging.getLogger(__name__)
router = APIRouter()
templates_router = APIRouter()


def _template(answers: PlanTemplateRequest) -> list[TemplateGroup]:
    return build_template(
        goals=answers.goals,
        household=answers.household,
        debts=answers.debts,
        transport=answers.transport,
        fun=answers.fun,
    )


@templates_router.post("", response_model=PlanTemplateResponse)
@limiter.limit("30/minute", key_func=get_remote_address)
def preview_template(request: Request, body: PlanTemplateRequest) -> PlanTemplateResponse:
    """The starter plan these answers build, for the questionnaire to show
    before sign-up. Needs no account; ``POST /plans`` with the same answers
    creates exactly this."""
    return PlanTemplateResponse(
        groups=[
            TemplateGroupResponse(
                name=g.name,
                categories=[
                    TemplateCategoryResponse(name=c.name, emoji=c.emoji) for c in g.categories
                ],
            )
            for g in _template(body)
        ]
    )


def _plan_response(db: Session, plan_id: str, user_id: str) -> PlanResponse:
    plan = db.get(Plan, plan_id)
    if plan is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Plan not found")
    rows = (
        db.query(PlanMember, User)
        .join(User, User.id == PlanMember.user_id)
        .filter(PlanMember.plan_id == plan_id)
        .order_by(PlanMember.created_at)
        .all()
    )
    members = [
        PlanMemberResponse(
            user_id=UUID(m.user_id), name=user.name, role=m.role, joined_at=m.created_at
        )
        for m, user in rows
    ]
    role = next(m.role for m, _ in rows if m.user_id == user_id)
    return PlanResponse(
        id=UUID(plan.id),
        name=plan.name,
        currency=plan.currency,
        role=role,
        owner_name=next(user.name for m, user in rows if m.role == PlanRole.owner),
        is_locked=not plan_is_covered(db, plan.id),
        member_count=len(members),
        created_at=plan.created_at,
        members=members,
        has_transactions=has_transactions(db, plan.id),
    )


@router.get("", response_model=list[PlanSummary])
def list_plans(
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[PlanSummary]:
    """Every plan the user belongs to, oldest first. Open without a
    subscription, as exporting one is."""
    now, owner = datetime.now(UTC), aliased(PlanMember)
    counts = (
        db.query(PlanMember.plan_id, func.count(PlanMember.id).label("n"))
        .group_by(PlanMember.plan_id)
        .subquery()
    )
    rows = (
        db.query(Plan, PlanMember.role, counts.c.n, User, Subscription.access_until)
        .join(PlanMember, PlanMember.plan_id == Plan.id)
        .join(counts, counts.c.plan_id == Plan.id)
        .join(owner, and_(owner.plan_id == Plan.id, owner.role == PlanRole.owner))
        .join(User, User.id == owner.user_id)
        .outerjoin(Subscription, Subscription.user_id == owner.user_id)
        .filter(PlanMember.user_id == current_user.id)
        .order_by(Plan.created_at)
        .all()
    )
    return [
        PlanSummary(
            id=UUID(plan.id),
            name=plan.name,
            currency=plan.currency,
            role=role,
            owner_name=who.name,
            is_locked=access_until is None or access_until <= now,
            member_count=n,
            created_at=plan.created_at,
        )
        for plan, role, n, who, access_until in rows
    ]


@router.post("", response_model=PlanResponse, status_code=status.HTTP_201_CREATED)
def create(
    body: PlanCreateRequest,
    current_user: CurrentUser = Depends(require_own_access),
    db: Session = Depends(get_db),
) -> PlanResponse:
    """Create a plan owned by the user, in `currency`. With the
    questionnaire's answers it starts with their template (and keeps the
    answers); with `categories_from`, with the categories that plan shows;
    without either, with the default ones. Needs the user's own subscription,
    which covers the plan."""
    answers = body.onboarding
    source = str(body.categories_from) if body.categories_from else None
    if source is not None and not is_member(db, source, current_user.id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Plan not found")
    plan = create_plan(
        db,
        current_user.id,
        body.name or DEFAULT_PLAN_NAME,
        template=_template(answers) if answers else None,
        currency=body.currency,
        categories_from=source,
    )
    if answers:
        db.add(
            OnboardingAnswers(
                user_id=current_user.id,
                plan_id=plan.id,
                answers=answers.model_dump(mode="json"),
            )
        )
    db.commit()
    # The user's other phones list it too.
    notify_user(current_user.id, ["plan"])
    logger.info("Plan created: plan=%s user=%s", plan.id, current_user.id)
    return _plan_response(db, plan.id, current_user.id)


@router.get("/{plan_id}", response_model=PlanResponse)
def get_plan(
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> PlanResponse:
    return _plan_response(db, plan.id, plan.user_id)


@router.patch("/{plan_id}", response_model=PlanResponse)
def update_plan(
    body: PlanUpdateRequest,
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> PlanResponse:
    """Rename the plan or change its currency. Owner only. A new currency
    relabels every amount and converts none, so it can only change while the
    plan has no transactions."""
    require_owner(plan)
    row = db.get(Plan, plan.id)
    assert row is not None  # get_current_plan checked membership
    if body.name is not None:
        row.name = body.name
    if body.currency is not None and body.currency != row.currency:
        if has_transactions(db, plan.id):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This plan has transactions, so its currency can't change.",
            )
        set_currency(db, row, body.currency)
    db.commit()
    notify_plan(db, plan.id, ["plan"])
    return _plan_response(db, plan.id, plan.user_id)


@router.get(
    "/{plan_id}/export",
    response_class=Response,
    responses={200: {"content": {"text/csv": {"schema": {"type": "string"}}}}},
)
def export(
    plan: CurrentPlan = Depends(get_plan_of_member),
    db: Session = Depends(get_db),
) -> Response:
    """Every transaction in the plan, as a spreadsheet (CSV). Open without a
    subscription: nobody pays to leave with their own data."""
    return Response(transactions_csv(db, plan.id, plan.currency), media_type="text/csv")


@router.post("/{plan_id}/fresh-start", status_code=status.HTTP_204_NO_CONTENT)
def start_again(
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> None:
    """Begin the plan again from what its accounts hold now. Owner only, and it
    can't be undone."""
    require_owner(plan)
    fresh_start(db, plan.id, plan.user_id)
    db.commit()
    notify_plan(db, plan.id, ["accounts", "transactions", "budget", "nudges"])
    logger.info("Fresh start: plan=%s user=%s", plan.id, plan.user_id)


@router.delete("/{plan_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete(
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> None:
    """Delete the plan and everything in it, for every member. Owner only."""
    require_owner(plan)
    members = [
        str(uid) for (uid,) in db.query(PlanMember.user_id).filter(PlanMember.plan_id == plan.id)
    ]
    delete_plan(db, plan.id)
    db.commit()
    for member in members:
        notify_user(member, ["plan"])
    logger.info("Plan deleted: plan=%s user=%s", plan.id, plan.user_id)
