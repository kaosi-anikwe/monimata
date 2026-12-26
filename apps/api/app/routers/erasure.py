# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""For the auth hub, not the app: erase what a user has here.

The hub calls it once the user has typed the code it emailed them, with a
token it signs for that user and that only it can sign.
"""

from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials
from jose import JWTError
from jose.exceptions import JWKError
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import bearer_scheme
from app.core.security import decode_erase_token
from app.models.plan import Plan
from app.models.user import User
from app.services.erasure import erase_plans
from app.services.together import member_ids, tell
from app.ws_manager import notify_plan

logger = logging.getLogger(__name__)
router = APIRouter()


@router.post("/erasure", status_code=status.HTTP_204_NO_CONTENT, include_in_schema=False)
def erase(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> None:
    try:
        user_id = decode_erase_token(credentials.credentials)
    except (JWTError, JWKError, KeyError):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")
    leaver = db.get(User, user_id)
    name = leaver.name if leaver else "Someone"
    shared = erase_plans(db, user_id)
    db.commit()
    for plan_id, heir in shared.items():
        plan = db.get(Plan, plan_id)
        if plan is None:
            continue
        others = [uid for uid in member_ids(db, plan_id) if uid != heir]
        names = {"plan": plan.name, "name": name}
        if heir is not None:
            tell(db, [heir], "plan_inherited", names, plan_id=plan_id)
        tell(db, others, "plan_left", names, plan_id=plan_id)
        notify_plan(db, plan_id, ["plan", "accounts", "transactions", "budget", "nudges"])
    logger.info("Erased a user's plans")
