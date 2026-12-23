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
