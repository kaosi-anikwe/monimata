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
MoniMata Together: who shares a plan, inviting them, joining, leaving and
handing a plan over. The rules are in ``app.services.together``.

  GET    /plans/{id}/together             Who shares it
  POST   /plans/{id}/invites              Invite one more person (owner)
  DELETE /plans/{id}/invites/{invite_id}  Cancel an invite (owner)
  DELETE /plans/{id}/members/{user_id}    Remove someone (owner), or leave
  POST   /plans/{id}/owner                Hand the plan over (owner)
  GET    /invites/{code}                  What an invite is for
  POST   /invites/{code}/accept           Join

Leaving and handing over work without a subscription: a locked plan is when
they're needed.
"""

from __future__ import annotations

import logging
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request, status
from slowapi.util import get_remote_address
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import (
    CurrentPlan,
    CurrentUser,
    get_current_plan,
    get_current_user,
    get_optional_user,
    get_plan_of_member,
    require_owner,
)
from app.core.limiter import limiter
from app.models.plan import Plan, PlanInvite, PlanMember
from app.models.user import User
from app.schemas.together import (
    InvitePreviewResponse,
    InviteRequest,
    InviteResponse,
    JoinedResponse,
    OwnerRequest,
    PersonResponse,
    TogetherMemberResponse,
    TogetherResponse,
)
from app.services import together
from app.services.plans import is_member
from app.ws_manager import notify_plan, notify_user

logger = logging.getLogger(__name__)
router = APIRouter()
invites_router = APIRouter()


def _refuse(why: together.CantShare) -> HTTPException:
    return HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(why))


def _no_invite() -> HTTPException:
    return HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invite not found")


def _name(db: Session, user_id: str) -> str:
    user = db.get(User, user_id)
    return user.name if user else "Someone"


def _words(db: Session, plan_id: str, user_id: str) -> dict[str, str]:
    """What an update about this plan, and what this person did, is filled with."""
    return {"plan": _plan_name(db, plan_id), "name": _name(db, user_id)}


def _plan_name(db: Session, plan_id: str) -> str:
    plan = db.get(Plan, plan_id)
    return plan.name if plan else ""


def _invite_response(db: Session, invite: PlanInvite) -> InviteResponse:
    picked = invite.user_id is not None
    return InviteResponse(
        id=UUID(invite.id),
        name=_name(db, invite.user_id) if invite.user_id is not None else None,
        link=None if picked else together.link(invite),
        expires_at=invite.expires_at,
    )


@router.get("/together", response_model=TogetherResponse)
def who_shares(
    plan: CurrentPlan = Depends(get_plan_of_member),
    db: Session = Depends(get_db),
) -> TogetherResponse:
    rows = (
        db.query(PlanMember, User)
        .join(User, User.id == PlanMember.user_id)
        .filter(PlanMember.plan_id == plan.id)
        .order_by(PlanMember.user_id != plan.user_id, PlanMember.created_at)
        .all()
    )
    members = [
        TogetherMemberResponse(
            user_id=UUID(user.id),
            name=user.name,
            role=seat.role,
            joined_at=seat.created_at,
            take_over=(
                together.take_over(db, plan.id, user.id)
                if plan.is_owner and user.id != plan.user_id
                else None
            ),
        )
        for seat, user in rows
    ]
    if not plan.is_owner:
        return TogetherResponse(members=members, invites=[], places_left=0, known=[])
    return TogetherResponse(
        members=members,
        invites=[_invite_response(db, i) for i in together.pending_invites(db, [plan.id])],
        places_left=together.places_left(db, plan.user_id),
        known=[
            PersonResponse(user_id=UUID(u.id), name=u.name)
            for u in together.known_people(db, plan.id, plan.user_id)
        ],
    )


@router.post("/invites", response_model=InviteResponse, status_code=status.HTTP_201_CREATED)
def invite(
    body: InviteRequest,
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> InviteResponse:
    """A link one person can use within seven days, or, for someone the owner
    shares another plan with, an update that invites them. Owner only."""
    require_owner(plan)
    user_id = str(body.user_id) if body.user_id else None
    try:
        row = together.invite(db, plan.id, plan.user_id, user_id)
    except together.CantShare as why:
        raise _refuse(why) from why
    db.commit()
    response = _invite_response(db, row)
    if user_id is not None:
        together.tell(
            db,
            [user_id],
            "plan_invited",
            _words(db, plan.id, plan.user_id),
            context={"invite_code": row.code},
        )
        notify_user(user_id, ["nudges"])
    notify_user(plan.user_id, ["plan"])
    return response


@router.delete("/invites/{invite_id}", status_code=status.HTTP_204_NO_CONTENT)
def cancel_invite(
    invite_id: UUID,
    plan: CurrentPlan = Depends(get_plan_of_member),
    db: Session = Depends(get_db),
) -> None:
    """Its link stops working. Owner only."""
    require_owner(plan)
    db.query(PlanInvite).filter(
        PlanInvite.id == str(invite_id),
        PlanInvite.plan_id == plan.id,
        PlanInvite.accepted_by.is_(None),
    ).delete(synchronize_session=False)
    db.commit()
    notify_user(plan.user_id, ["plan"])


@router.delete("/members/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_member(
    user_id: UUID,
    plan: CurrentPlan = Depends(get_plan_of_member),
    db: Session = Depends(get_db),
) -> None:
    """The owner removes someone, or a member leaves. The owner can't leave:
    they hand the plan over first, or delete it."""
    target = str(user_id)
    leaving = target == plan.user_id
    if not leaving:
        require_owner(plan)
    elif plan.is_owner:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Hand the plan over to someone first, or delete it.",
        )
    if not is_member(db, plan.id, target):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not in this plan")
    together.leave(db, plan.id, target, by=plan.user_id)
    db.commit()
    words = _words(db, plan.id, plan.user_id)
    if leaving:
        others = together.member_ids(db, plan.id)
        together.tell(db, others, "plan_left", words, plan_id=plan.id)
    else:
        together.tell(db, [target], "plan_removed", words)
    notify_plan(db, plan.id, ["plan", "accounts", "transactions", "budget", "nudges"])
    notify_user(target, ["plan", "nudges"])
    logger.info("Left a plan: plan=%s user=%s by=%s", plan.id, target, plan.user_id)


@router.post("/owner", status_code=status.HTTP_204_NO_CONTENT)
def hand_over(
    body: OwnerRequest,
    plan: CurrentPlan = Depends(get_plan_of_member),
    db: Session = Depends(get_db),
) -> None:
    """Make another member the owner. They need a subscription of their own,
    which then covers the plan. Owner only."""
    require_owner(plan)
    to = str(body.user_id)
    try:
        together.hand_over(db, plan.id, plan.user_id, to)
    except together.CantShare as why:
        raise _refuse(why) from why
    db.commit()
    others = [uid for uid in together.member_ids(db, plan.id) if uid not in (to, plan.user_id)]
    together.tell(db, [to], "plan_yours", _words(db, plan.id, plan.user_id), plan_id=plan.id)
    together.tell(db, others, "plan_owner", _words(db, plan.id, to), plan_id=plan.id)
    notify_plan(db, plan.id, ["plan", "nudges"])
    logger.info("Handed a plan over: plan=%s from=%s to=%s", plan.id, plan.user_id, to)


@invites_router.get("/{code}", response_model=InvitePreviewResponse)
@limiter.limit("30/minute", key_func=get_remote_address)
def preview_invite(
    request: Request,
    code: str,
    current_user: CurrentUser | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
) -> InvitePreviewResponse:
    """What the invite is for. Open to anyone with the link, before they have
    an account; signed in, it also says what joining changes for them."""
    user_id = current_user.id if current_user else None
    try:
        row = together.find_invite(db, code, user_id)
    except together.NoInvite as none:
        raise _no_invite() from none
    already = user_id is not None and is_member(db, row.plan_id, user_id)
    both = together.accounts_in_both(db, row.plan_id, user_id) if user_id and not already else []
    return InvitePreviewResponse(
        plan_name=_plan_name(db, row.plan_id),
        owner_name=together.owner_of(db, row.plan_id).name,
        state=together.invite_state(db, row),
        plan_id=UUID(row.plan_id) if already else None,
        accounts_in_both=[a.alias or a.institution for a in both],
    )


@invites_router.post("/{code}/accept", response_model=JoinedResponse)
@limiter.limit("30/minute")
def accept_invite(
    request: Request,
    code: str,
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> JoinedResponse:
    """Join the plan. Needs no subscription: the owner's covers it."""
    try:
        plan_id, joined, touched = together.join(db, code, current_user.id)
    except together.NoInvite as none:
        raise _no_invite() from none
    except together.CantShare as why:
        raise _refuse(why) from why
    db.commit()
    if joined:
        others = [uid for uid in together.member_ids(db, plan_id) if uid != current_user.id]
        together.tell(
            db,
            others,
            "plan_joined",
            _words(db, plan_id, current_user.id),
            plan_id=plan_id,
        )
        notify_plan(db, plan_id, ["plan", "nudges"])
        for other in touched:
            notify_plan(db, other, ["accounts", "transactions", "budget"])
        logger.info("Joined a plan: plan=%s user=%s", plan_id, current_user.id)
    return JoinedResponse(plan_id=UUID(plan_id))
