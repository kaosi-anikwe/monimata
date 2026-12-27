# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Turns away versions of the mobile app that are too old to work with this API.

The app sends its version with every request::

    X-App-Version: 0.9.0

Below ``MIN_APP_VERSION`` it gets the following, and shows a page that leads to
the store::

    HTTP 426 Upgrade Required
    {"detail": "App update required", "min_version": "0.9.0"}

Every version of the app sends the header, so a request without it isn't the
app's own: a webhook, the auth hub, a health check, or the native code that
answers a push or sends a shared file. Those go through, and so does everything
while ``MIN_APP_VERSION`` is empty or "0.0.0".
"""

from __future__ import annotations

import logging

from packaging.version import InvalidVersion, Version
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

logger = logging.getLogger(__name__)


def _parse(version: str | None, name: str) -> Version | None:
    if not version:
        return None
    try:
        return Version(version)
    except InvalidVersion:
        logger.error("%s=%r is not a valid version, so it isn't checked", name, version)
        return None


class MinAppVersionMiddleware(BaseHTTPMiddleware):
    """Answers 426 to versions of the app below the minimum."""

    def __init__(self, app, min_version: str) -> None:
        super().__init__(app)
        self._min = _parse(min_version, "MIN_APP_VERSION")

    async def dispatch(self, request: Request, call_next) -> Response:  # type: ignore[override]
        if self._min is not None:
            version = _parse(request.headers.get("X-App-Version"), "X-App-Version")
            if version is not None and version < self._min:
                return JSONResponse(
                    status_code=426,
                    content={
                        "detail": "App update required",
                        "min_version": str(self._min),
                    },
                )
        return await call_next(request)
