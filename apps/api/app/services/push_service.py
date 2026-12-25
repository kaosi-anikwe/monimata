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

A user's phones are their ``push_devices``. Android shows each push in
the channel the app registered for its kind: ``nudges``, ``updates`` or
``transactions``. A phone that hides amounts gets the push without them.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from typing import TYPE_CHECKING, Any, Literal

import httpx

from app.core.money import hide_amounts

if TYPE_CHECKING:
    from sqlalchemy.orm import Session

    from app.models.push_device import PushDevice
    from app.models.user import User

logger = logging.getLogger(__name__)

EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send"

Channel = Literal["nudges", "updates", "transactions"]


@dataclass(frozen=True)
class Push:
    title: str
    body: str
    channel: Channel
    data: dict[str, Any] = field(default_factory=dict)
    # What a phone that hides amounts says instead: the same with its amounts
    # blanked, unless there's something better to say.
    title_hidden: str | None = None
    body_hidden: str | None = None
    # Which of the app's sets of buttons it has.
    buttons: str | None = None
    # Pushes that share one are stacked together.
    stack: str | None = None
    # Lets an iPhone confirm without opening the app (``ConfirmPass``).
    confirm_pass: str | None = None

    def message(self, device: PushDevice) -> dict[str, Any]:
        """What Expo is sent for one phone."""
        title, body = self.title, self.body
        if device.hide_amounts:
            title = hide_amounts(title) if self.title_hidden is None else self.title_hidden
            body = hide_amounts(body) if self.body_hidden is None else self.body_hidden
        message = {
            "to": device.token,
            "sound": "default",
            "title": title,
            "body": body,
            "data": self.data,
            "priority": "high",
            "channelId": self.channel,
        }
        if self.buttons:
            message["categoryId"] = self.buttons
        if self.stack:
            message["threadId"] = self.stack
        # Android runs the app's own code for the button, which is signed in.
        if self.confirm_pass and device.platform == "ios":
            message["data"] = {**self.data, "confirm_pass": self.confirm_pass}
        return message


def send_push_notifications(messages: list[dict[str, Any]]) -> list[str]:
    """Send each message to its phone.

    Returns the tokens Expo reports as ``DeviceNotRegistered`` (the app was
    uninstalled, or the token was replaced), which the caller should forget.
    Never raises: other failures are logged and swallowed.
    """
    if not messages:
        return []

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
            for message, ticket in zip(messages, tickets, strict=False):
                if ticket.get("status") != "error":
                    continue
                token = message["to"]
                err = (ticket.get("details") or {}).get("error", "")
                if err == "DeviceNotRegistered":
                    logger.warning("push_service: DeviceNotRegistered token=%s...", token[:30])
                    gone.append(token)
                else:
                    logger.warning("push_service: Expo delivery error: %s", ticket.get("message"))
    except Exception:
        logger.warning(
            "push_service: failed to deliver %d notification(s)", len(messages), exc_info=True
        )
    return gone


def push_to_user(db: Session, user: User, push: Push) -> None:
    """Send a push to every phone ``user`` is signed in on, and forget the
    phones Expo no longer knows."""
    from app.models.push_device import PushDevice

    gone = send_push_notifications([push.message(device) for device in user.push_devices])
    if gone:
        db.query(PushDevice).filter(PushDevice.token.in_(gone)).delete(synchronize_session=False)
        db.expire(user, ["push_devices"])
        db.flush()
