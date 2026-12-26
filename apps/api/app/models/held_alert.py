# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Bank Alerts MoniMata couldn't place on an account.

An alert is held, not dropped, when it names an account the user hasn't
added, when it could be either of two accounts at the same bank, or when its
account is closed. Held alerts keep only what was read from the email, never
the email, and go after 30 days.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import BigInteger, DateTime, ForeignKey, Text
from sqlalchemy.dialects.postgresql import ARRAY, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base

# How long a held alert waits for its account.
HOLD_DAYS = 30


class HeldAlert(Base):
    __tablename__ = "held_alerts"

    id: Mapped[str] = mapped_column(
        UUID(as_uuid=False), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    user_id: Mapped[str] = mapped_column(
        UUID(as_uuid=False), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    # unknown: no account matches. ambiguous: two or more could. closed: its
    # account is closed.
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    bank_slug: Mapped[str] = mapped_column(Text, nullable=False)
    # The digits the alert shows, when it shows any (OPay's show none).
    account_last4: Mapped[str | None] = mapped_column(Text, nullable=True)
    # The accounts it could be (ambiguous) or is (closed).
    account_ids: Mapped[list[str]] = mapped_column(
        ARRAY(UUID(as_uuid=False)), nullable=False, default=list
    )
    type: Mapped[str] = mapped_column(Text, nullable=False)  # credit | debit
    amount: Mapped[int] = mapped_column(BigInteger, nullable=False)  # milliunits, positive
    balance_after: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    currency: Mapped[str] = mapped_column(Text, nullable=False, default="NGN")
    narration: Mapped[str] = mapped_column(Text, nullable=False)
    external_ref: Mapped[str | None] = mapped_column(Text, nullable=True)
    date: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(UTC)
    )
