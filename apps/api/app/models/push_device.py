# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""A phone that receives the user's push notifications."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import TYPE_CHECKING

from sqlalchemy import Boolean, DateTime, ForeignKey, String, Text, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.clock import LAGOS_TZ
from app.core.database import Base

if TYPE_CHECKING:
    from app.models.user import User


class PushDevice(Base):
    """One Expo push token. A token belongs to whoever signed in on that phone
    last; signing out removes it, so one person's nudges never reach the next
    person to use the phone."""

    __tablename__ = "push_devices"

    token: Mapped[str] = mapped_column(Text, primary_key=True)
    user_id: Mapped[str] = mapped_column(
        UUID(as_uuid=False),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    platform: Mapped[str] = mapped_column(String(16), nullable=False)
    # The phone's IANA time zone. Quiet hours and the daily limits follow the
    # zone of the user's most recently seen phone.
    time_zone: Mapped[str] = mapped_column(Text, nullable=False, default=LAGOS_TZ)
    # The phone hides amounts, so its pushes leave them out.
    hide_amounts: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    last_seen_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(UTC)
    )

    user: Mapped[User] = relationship(back_populates="push_devices")
