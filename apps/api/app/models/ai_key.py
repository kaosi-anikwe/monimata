# MoniMata - zero-based budgeting for Nigerians
# Copyright (C) 2026  MoniMata Contributors
#
# SPDX-License-Identifier: AGPL-3.0-or-later

"""AiKey: the user's own key to an AI provider, one per user.

The key is encrypted with Fernet. It's decrypted only to call the provider, and
never logged, put in an exception or returned by a route.
"""

from __future__ import annotations

from datetime import UTC, date, datetime
from typing import Literal

from sqlalchemy import Date, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core import clock
from app.core.database import Base

AiProvider = Literal["gemini", "openai", "anthropic"]
# ``refused``: the provider no longer takes the key, so it isn't used again.
# ``no_credit``: it's tried with each new Transaction, until there's credit.
AiKeyProblem = Literal["refused", "no_credit"]


class AiKey(Base):
    __tablename__ = "ai_keys"

    user_id: Mapped[str] = mapped_column(
        UUID(as_uuid=False), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    provider: Mapped[AiProvider] = mapped_column(String(20), nullable=False)
    encrypted_key: Mapped[str] = mapped_column(Text, nullable=False)
    problem: Mapped[AiKeyProblem | None] = mapped_column(String(20), nullable=True)
    added_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(UTC)
    )
    # How many Transactions it gave a Category in ``filed_month``, its latest.
    filed: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    filed_month: Mapped[date | None] = mapped_column(Date, nullable=True)

    @property
    def filed_this_month(self) -> int:
        return self.filed if self.filed_month == clock.current_month() else 0

    def count(self, filed: int) -> None:
        self.filed = self.filed_this_month + filed
        self.filed_month = clock.current_month()
