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
FastAPI dependencies for who is asking and which plan they are working in.

``get_current_user`` returns a stateless CurrentUser from the signed token.
``get_current_plan`` resolves the ``{plan_id}`` path parameter of a
plan-scoped route and checks the user is a member.

Access: nothing works without an active trial or subscription, read
from the auth hub's ``subscriptions`` table, never from the token, so an
ended subscription stops at once. A plan is covered by its owner's
subscription, so members of a shared plan don't each pay.

- ``get_current_plan`` refuses a plan whose owner has no access.
- ``require_access`` guards the user's own routes (nudges, AI keys, content):
  their own subscription, or membership of a covered plan.
- ``require_own_access`` guards creating a plan: the new plan is covered by
  the subscription of the user who creates it.

Listing plans and exporting one need no access (``get_plan_of_member``): nobody
pays to leave with their own data.

Refusals are 402 with detail ``subscription_required``.
"""

from __future__ import annotations

from datetime import UTC, datetime
from uuid import UUID

from fastapi import Depends, HTTPException, Path, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError
from jose.exceptions import JWKError
from pydantic import BaseModel
from sqlalchemy import exists, select
from sqlalchemy.orm import Session, aliased

from app.core.database import get_db
from app.core.security import decode_access_token

bearer_scheme = HTTPBearer()
_optional_bearer = HTTPBearer(auto_error=False)

SUBSCRIPTION_REQUIRED = "subscription_required"


class CurrentUser(BaseModel):
    """Stateless identity extracted from the RS256 JWT claims."""

    id: str
    username: str | None = None


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
) -> CurrentUser:
    token = credentials.credentials
    try:
        payload = decode_access_token(token)
        return CurrentUser(
            id=payload["sub"],
            username=payload.get("usr"),
        )
    except (JWTError, JWKError, KeyError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
            headers={"WWW-Authenticate": "Bearer"},
        )


def get_optional_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_optional_bearer),
) -> CurrentUser | None:
    """The user, or None without a token. A token that doesn't work is still
    refused, so the app renews it."""
    return get_current_user(credentials) if credentials else None


class CurrentPlan(BaseModel):
    """The plan a plan-scoped request works in, and the member making it."""

    id: str
    user_id: str
    role: str
    # ISO 4217: how the plan's amounts are shown and rounded.
    currency: str = "NGN"

    @property
    def is_owner(self) -> bool:
        return self.role == "owner"


def get_plan_of_member(
    plan_id: UUID = Path(description="The plan the request works in"),
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CurrentPlan:
    """Resolve ``{plan_id}`` and check membership, with or without access.

    A plan the user does not belong to answers 404, the same as one that does
    not exist, so plan ids cannot be probed.
    """
    from app.models.plan import Plan, PlanMember

    row = (
        db.query(PlanMember.role, Plan.currency)
        .join(Plan, Plan.id == PlanMember.plan_id)
        .filter(PlanMember.plan_id == str(plan_id), PlanMember.user_id == current_user.id)
        .first()
    )
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Plan not found")
    return CurrentPlan(
        id=str(plan_id), user_id=current_user.id, role=row.role, currency=row.currency
    )


def require_owner(plan: CurrentPlan) -> None:
    if not plan.is_owner:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="Only the plan's owner can do this"
        )


def get_current_plan(
    plan: CurrentPlan = Depends(get_plan_of_member),
    db: Session = Depends(get_db),
) -> CurrentPlan:
    """The plan a request works in: the user's, and covered by its owner."""
    if not plan_is_covered(db, plan.id):
        raise _subscription_required()
    return plan


# ── Access ────────────────────────────────────────────────────────────────────


def _subscription_required() -> HTTPException:
    return HTTPException(status_code=status.HTTP_402_PAYMENT_REQUIRED, detail=SUBSCRIPTION_REQUIRED)


def _active(now: datetime):  # noqa: ANN202 — a SQL condition
    from app.models.subscription import Subscription

    return Subscription.access_until > now


def has_own_access(db: Session, user_id: str) -> bool:
    from app.models.subscription import Subscription

    return bool(
        db.scalar(
            select(exists().where(Subscription.user_id == user_id, _active(datetime.now(UTC))))
        )
    )


def plan_is_covered(db: Session, plan_id: str) -> bool:
    """Whether the plan's owner has access."""
    from app.models.plan import PlanMember, PlanRole
    from app.models.subscription import Subscription

    return bool(
        db.scalar(
            select(
                exists().where(
                    PlanMember.plan_id == plan_id,
                    PlanMember.role == PlanRole.owner,
                    Subscription.user_id == PlanMember.user_id,
                    _active(datetime.now(UTC)),
                )
            )
        )
    )


def has_access(db: Session, user_id: str) -> bool:
    """Their own subscription, or a seat on a plan whose owner has one."""
    if has_own_access(db, user_id):
        return True
    from app.models.plan import PlanMember, PlanRole
    from app.models.subscription import Subscription

    owner = aliased(PlanMember)
    return bool(
        db.scalar(
            select(
                exists().where(
                    PlanMember.user_id == user_id,
                    owner.plan_id == PlanMember.plan_id,
                    owner.role == PlanRole.owner,
                    Subscription.user_id == owner.user_id,
                    _active(datetime.now(UTC)),
                )
            )
        )
    )


def require_access(
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CurrentUser:
    if not has_access(db, current_user.id):
        raise _subscription_required()
    return current_user


def require_own_access(
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CurrentUser:
    if not has_own_access(db, current_user.id):
        raise _subscription_required()
    return current_user
