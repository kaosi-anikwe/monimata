# MoniMata - zero-based budgeting for Nigerians
# Copyright (C) 2026  MoniMata Contributors
#
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Help: the guides, posts and answers the team publishes in Sanity.

Open to anyone. The same articles are on the website, whose links open the app,
and someone without a session or a subscription can read them too.
"""

from __future__ import annotations

import logging
from collections.abc import Awaitable, Callable
from typing import TypeVar

import httpx
from fastapi import APIRouter, HTTPException, Request, status
from pydantic import BaseModel

from app.core.limiter import limiter
from app.core.redis_client import get_async_redis
from app.schemas.help import Article, Help
from app.services.help import fetch_article, fetch_help

logger = logging.getLogger(__name__)
router = APIRouter()

T = TypeVar("T", bound=BaseModel)

# How long until something newly published shows in the app.
_CACHE_SECONDS = 600


async def _cached(key: str, model: type[T], fetch: Callable[[], Awaitable[T | None]]) -> T | None:
    redis = await get_async_redis()
    if saved := await redis.get(key):
        return model.model_validate_json(saved)
    try:
        found = await fetch()
    except httpx.HTTPError as exc:
        logger.error("Sanity request failed: %s", type(exc).__name__)
        raise HTTPException(
            status.HTTP_502_BAD_GATEWAY, "Help isn't available right now. Try again in a moment."
        ) from exc
    if found is not None:
        await redis.set(key, found.model_dump_json(), ex=_CACHE_SECONDS)
    return found


@router.get("", response_model=Help, operation_id="getHelp")
@limiter.limit("60/minute")
async def get_help(request: Request) -> Help:
    """Every article, by section, and the questions with their answers."""
    found = await _cached("help", Help, fetch_help)
    assert found is not None
    return found


@router.get("/articles/{slug}", response_model=Article, operation_id="getArticle")
@limiter.limit("120/minute")
async def get_article(request: Request, slug: str) -> Article:
    """One article, whole."""
    found = await _cached(f"help:article:{slug}", Article, lambda: fetch_article(slug))
    if found is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "That article isn't here any more.")
    return found
