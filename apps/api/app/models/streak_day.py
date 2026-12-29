# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

from __future__ import annotations

from datetime import date
from typing import Literal

from sqlalchemy import Date, ForeignKey, String
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base

DayKind = Literal["reviewed", "quiet", "free", "missed"]


class StreakDay(Base):
    """What one day, on the user's clock, did for their Streak. They
    ``reviewed``, added or edited a Transaction, which adds to it. It was
    ``quiet``, with nothing waiting for them, or the week's ``free`` day, which
    both only keep it. Or they ``missed`` it, which ended the Streak."""

    __tablename__ = "streak_days"

    user_id: Mapped[str] = mapped_column(
        UUID(as_uuid=False), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    day: Mapped[date] = mapped_column(Date, primary_key=True)
    kind: Mapped[DayKind] = mapped_column(String(10), nullable=False)
