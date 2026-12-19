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
plan-scoped route and checks the user is a member (ADR 0005).
"""

from __future__ import annotations

from uuid import UUID

from fastapi import Depends, HTTPException, Path, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError
from jose.exceptions import JWKError
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import decode_access_token

bearer_scheme = HTTPBearer()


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


class CurrentPlan(BaseModel):
    """The plan a plan-scoped request works in, and the member making it."""

    id: str
    user_id: str
    role: str

    @property
    def is_owner(self) -> bool:
        return self.role == "owner"


def get_current_plan(
    plan_id: UUID = Path(description="The plan the request works in"),
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CurrentPlan:
    """Resolve ``{plan_id}`` and check membership.

    A plan the user does not belong to answers 404, the same as one that does
    not exist, so plan ids cannot be probed.
    """
    from app.models.plan import PlanMember

    member = (
        db.query(PlanMember)
        .filter(PlanMember.plan_id == str(plan_id), PlanMember.user_id == current_user.id)
        .first()
    )
    if member is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Plan not found")
    return CurrentPlan(id=str(plan_id), user_id=current_user.id, role=member.role)
