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

from __future__ import annotations

import uuid
from datetime import UTC, date, datetime
from typing import TYPE_CHECKING

from sqlalchemy import Boolean, Date, DateTime, Integer, Text, text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base

if TYPE_CHECKING:
    from app.models.nudge import Nudge
    from app.models.push_device import PushDevice

# How many nudges a day reach the user, unless they choose otherwise.
DAILY_NUDGES = 5

DEFAULT_NUDGE_SETTINGS = {
    "quiet_hours_start": "23:00",
    "quiet_hours_end": "07:00",
    "fatigue_limit": DAILY_NUDGES,
    "enabled": True,
    "updates_push": True,
    "transactions_push": True,
    "language": "pidgin",
}


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(
        UUID(as_uuid=False), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    username: Mapped[str] = mapped_column(Text, unique=True, nullable=True)
    # Read only to tell an email the user forwarded by hand from anyone else's,
    # so it's fetched only when asked for.
    email: Mapped[str] = mapped_column(Text, unique=True, nullable=True, deferred=True)
    # Read only to say who someone is to the people they share a plan with.
    first_name: Mapped[str | None] = mapped_column(Text, nullable=True, deferred=True)
    last_name: Mapped[str | None] = mapped_column(Text, nullable=True, deferred=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(UTC),
    )
    nudge_settings: Mapped[dict] = mapped_column(
        JSONB, nullable=False, default=DEFAULT_NUDGE_SETTINGS
    )
    onboarded: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    # How many evening nudges to review came since the user last reviewed
    # something, and the day of the latest, on their clock.
    review_nudges: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, server_default=text("0")
    )
    review_nudged_on: Mapped[date | None] = mapped_column(Date, nullable=True)
    # When Gmail last asked to forward to this user's address: the sign that
    # setting up bank alerts has started.
    forwarding_requested_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    @property
    def name(self) -> str:
        """Who they are to the people they share a plan with."""
        return " ".join(n for n in (self.first_name, self.last_name) if n) or "Someone"

    # relationships
    nudges: Mapped[list[Nudge]] = relationship(back_populates="user", cascade="all, delete-orphan")
    push_devices: Mapped[list[PushDevice]] = relationship(
        back_populates="user",
        cascade="all, delete-orphan",
        order_by="PushDevice.last_seen_at.desc()",
    )
