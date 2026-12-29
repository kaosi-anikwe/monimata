# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""The user's Streak. It's theirs, not a Plan's: what they do in any of their
Plans counts."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import CurrentUser, get_current_user
from app.models.user import User
from app.schemas.streak import StreakResponse
from app.services.streak import read_streak

router = APIRouter()  # /streak


@router.get("", response_model=StreakResponse)
def get_streak(
    current_user: CurrentUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> StreakResponse:
    user = db.get(User, current_user.id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    streak = read_streak(db, user)
    db.commit()
    return StreakResponse.model_validate(streak)
