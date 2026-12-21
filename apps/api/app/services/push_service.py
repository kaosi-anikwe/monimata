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
Push notifications, through Expo's push API
(https://exp.host/--/api/v2/push/send).

A user's phones are their ``push_devices`` (Q92). Android shows each push in
the channel the app registered for its kind: ``nudges`` or ``updates``.
"""

from __future__ import annotations

import logging
from typing import TYPE_CHECKING

import httpx

if TYPE_CHECKING:
    from sqlalchemy.orm import Session

    from app.models.user import User

logger = logging.getLogger(__name__)

EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send"


def send_push_notification(
    tokens: list[str],
    title: str,
    body: str,
    data: dict | None = None,
    channel_id: str = "nudges",
) -> list[str]:
    """Send one notification to each token.

    Returns the tokens Expo reports as ``DeviceNotRegistered`` (the app was
    uninstalled, or the token was replaced), which the caller should forget.
    Never raises: other failures are logged and swallowed.
    """
    if not tokens:
        return []

    messages = [
        {
            "to": token,
            "sound": "default",
            "title": title,
            "body": body,
            "data": data or {},
            "priority": "high",
            "channelId": channel_id,
        }
        for token in tokens
    ]

    gone: list[str] = []
    try:
        with httpx.Client(timeout=10.0) as client:
            resp = client.post(
                EXPO_PUSH_URL,
                json=messages,
                headers={
                    "Accept": "application/json",
                    "Accept-Encoding": "gzip, deflate",
                },
            )
            resp.raise_for_status()
            tickets = resp.json().get("data", [])
            if isinstance(tickets, dict):
                tickets = [tickets]
            # Expo answers with one ticket per message, in order.
            for token, ticket in zip(tokens, tickets, strict=False):
                if ticket.get("status") != "error":
                    continue
                err = (ticket.get("details") or {}).get("error", "")
                if err == "DeviceNotRegistered":
                    logger.warning("push_service: DeviceNotRegistered token=%s...", token[:30])
                    gone.append(token)
                else:
                    logger.warning("push_service: Expo delivery error: %s", ticket.get("message"))
    except Exception:
        logger.warning(
            "push_service: failed to deliver %d notification(s)", len(tokens), exc_info=True
        )
    return gone


def push_to_user(
    db: Session,
    user: User,
    title: str,
    body: str,
    data: dict | None = None,
    channel_id: str = "nudges",
) -> None:
    """Send a notification to every phone ``user`` is signed in on, and
    forget the phones Expo no longer knows."""
    from app.models.push_device import PushDevice

    tokens = [device.token for device in user.push_devices]
    gone = send_push_notification(tokens, title, body, data, channel_id)
    if gone:
        db.query(PushDevice).filter(PushDevice.token.in_(gone)).delete(synchronize_session=False)
        db.expire(user, ["push_devices"])
        db.flush()
