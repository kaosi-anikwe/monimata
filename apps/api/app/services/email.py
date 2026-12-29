# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""
Sending email, through Resend (https://resend.com).

Each email is a template kept there, and sent by its name. The auth hub saves
them all, so every MoniMata email looks the same. This API sends one:
``forwarding-setup``, with the blanks ADDRESS and LINK.
"""

from __future__ import annotations

import logging
from html import escape

import httpx

from app.core.config import settings

logger = logging.getLogger(__name__)


def send_email(to: str, template: str, **blanks: str) -> bool:
    """Send a template with its blanks filled in. Never raises: False means it
    didn't go."""
    if not settings.RESEND_API_KEY:
        logger.error("send_email: no RESEND_API_KEY, so '%s' didn't go", template)
        return False

    # Resend puts what it's given into the HTML as it is.
    variables = {name: escape(value) for name, value in blanks.items()}
    try:
        httpx.post(
            "https://api.resend.com/emails",
            headers={"Authorization": f"Bearer {settings.RESEND_API_KEY}"},
            json={"to": to, "template": {"id": template, "variables": variables}},
            timeout=15,
        ).raise_for_status()
    except httpx.HTTPStatusError as error:
        # Not why: Resend's answer can name the person it was for.
        status = error.response.status_code
        logger.error("send_email: '%s' didn't go: Resend said %s", template, status)
        return False
    except httpx.HTTPError as error:
        logger.error("send_email: '%s' didn't go: %s", template, type(error).__name__)
        return False
    logger.info("send_email: sent '%s'", template)
    return True
