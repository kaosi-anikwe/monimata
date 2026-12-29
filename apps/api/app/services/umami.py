# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Counts, kept in our own Umami.

Umami gets the name of what happened and nothing else: no person, address,
phone or time zone. It sees every count as coming from this server, so they
all look like one visitor, and none can be tied to another.
"""

from __future__ import annotations

import logging

import httpx

from app.core.config import settings

logger = logging.getLogger(__name__)

_TIMEOUT = httpx.Timeout(5.0)
# Umami quietly drops what its bot check catches, and that's any name that
# doesn't start as a browser's does.
_USER_AGENT = "Mozilla/5.0 (compatible; MoniMata)"
# Umami refuses a longer name.
NAME_MAX = 50


def count(names: list[str]) -> None:
    """Add one to each name's count. One that's lost isn't worth an error for
    anyone, so it's only logged. Does nothing without ``UMAMI_WEBSITE_ID``."""
    if not settings.UMAMI_WEBSITE_ID or not names:
        return
    events = [
        {
            "type": "event",
            "payload": {
                "website": settings.UMAMI_WEBSITE_ID,
                "hostname": "app",
                "url": "/",
                "name": name,
            },
        }
        for name in names
    ]
    try:
        response = httpx.post(
            f"{settings.UMAMI_URL}/api/batch",
            json=events,
            headers={"User-Agent": _USER_AGENT},
            timeout=_TIMEOUT,
        )
        response.raise_for_status()
        # It answers 200 even when it refused some.
        if refused := response.json().get("errors"):
            logger.warning("Umami refused %d of %d counts", refused, len(names))
    except (httpx.HTTPError, ValueError) as exc:
        logger.warning("Umami couldn't be reached: %s", type(exc).__name__)
