# MoniMata - zero-based budgeting for Nigerians
# Copyright (C) 2026  MoniMata Contributors
#
# SPDX-License-Identifier: AGPL-3.0-or-later

"""The user's own AI key, for the last categorisation tier.

GET    /ai      the key's provider and state, never the key
PUT    /ai/key  add one, or replace the one there is
DELETE /ai/key  remove it
"""

from __future__ import annotations

import logging
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import CurrentUser, get_current_user
from app.core.limiter import limiter
from app.core.security import encrypt_api_key
from app.models.ai_key import AiKey
from app.schemas.ai import AiKeyResponse, AiKeyWrite, AiResponse
from app.schemas.errors import ErrorDetail
from app.services import ai_filing, llm

logger = logging.getLogger(__name__)
router = APIRouter()


@router.get("", response_model=AiResponse)
def get_ai(
    db: Session = Depends(get_db), current_user: CurrentUser = Depends(get_current_user)
) -> AiResponse:
    key = db.get(AiKey, str(current_user.id))
    return AiResponse(key=AiKeyResponse.model_validate(key) if key else None)


def _refuse(code: int, detail: str) -> HTTPException:
    return HTTPException(status_code=code, detail=detail)


@router.put(
    "/key",
    response_model=AiKeyResponse,
    responses={422: {"model": ErrorDetail}, 503: {"model": ErrorDetail}},
)
@limiter.limit("10/minute")
def put_key(
    request: Request,
    body: AiKeyWrite,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(get_current_user),
) -> AiKey:
    """Check the key with its provider, keep it, and start on what waits. One
    that doesn't work changes nothing."""
    user_id = str(current_user.id)
    secret = body.key.get_secret_value().strip()
    # Anything else can't be a header, which is where a key goes.
    if not secret or not all("!" <= char <= "~" for char in secret):
        raise _refuse(422, "That doesn't look like an API key. Copy it again.")
    name = llm.APIS[body.provider].name
    db.commit()  # Nothing is held while the provider answers.
    try:
        ai_filing.check(body.provider, secret)
    except llm.AiError as error:
        logger.warning("AI key not added for user=%s. %s", user_id, error)
        if error.trouble == "refused":
            raise _refuse(
                422, f"{name} didn't accept this key. Check that you copied all of it."
            ) from None
        if error.trouble == "no_credit":
            raise _refuse(
                422, f"Your {name} account has no credit. Add some there, then try again."
            ) from None
        if error.trouble != "limited":
            raise _refuse(
                503, f"We couldn't check your key with {name}. Try again in a moment."
            ) from None

    key = db.get(AiKey, user_id) or AiKey(user_id=user_id, filed=0)
    key.provider = body.provider
    key.encrypted_key = encrypt_api_key(secret)
    key.problem = None
    key.added_at = datetime.now(UTC)
    db.add(key)
    db.commit()
    try:
        ai_filing.file_waiting(db, user_id)
    except Exception:
        # The key is kept, and works for what comes next.
        logger.exception("Couldn't start on what waits for user=%s", user_id)
    return key


@router.delete("/key", status_code=status.HTTP_204_NO_CONTENT)
def delete_key(
    db: Session = Depends(get_db), current_user: CurrentUser = Depends(get_current_user)
) -> None:
    db.query(AiKey).filter(AiKey.user_id == str(current_user.id)).delete()
    db.commit()
