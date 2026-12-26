# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""
A user's MoniMata subscription, read from the table the auth hub keeps.

The hub owns ``subscriptions`` (its migrations create it, alembic/env.py here
skips it) and fills it from RevenueCat. The API only reads when access ends:
no access, no plan data.
"""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import DateTime, ForeignKey
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class Subscription(Base):
    __tablename__ = "subscriptions"

    user_id: Mapped[str] = mapped_column(
        UUID(as_uuid=False), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    # When access ends, grace period included. Null: no access.
    access_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
