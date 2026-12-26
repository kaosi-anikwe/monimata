# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Banks people track that MoniMata can't read alerts from yet.

When someone adds an account at a bank without a parser ("Moniepoint"), the
name is counted here, so the banks asked for most get parsers first. Only
the bank's name is kept, never who asked.
"""

from __future__ import annotations

from datetime import UTC, datetime

from sqlalchemy import DateTime, Integer, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class BankRequest(Base):
    __tablename__ = "bank_requests"

    # Lower-cased, whitespace-collapsed name, so "Moniepoint " and "moniepoint" count once.
    key: Mapped[str] = mapped_column(Text, primary_key=True)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    last_requested_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(UTC)
    )
