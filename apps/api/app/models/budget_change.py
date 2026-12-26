# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""
The history of money moving in a plan's budget: every change to a
category's Assigned is a ``BudgetChange`` made of one or more
``BudgetMove`` rows, so it can be listed (Recent moves) and undone.

Assigned stays the stored figure (``BudgetMonth``); a change applies its
moves to it as it's made, undone or redone. A move with no category on one
side is from or to Ready to Assign.
"""

from __future__ import annotations

import uuid
from datetime import UTC, date, datetime

from sqlalchemy import BigInteger, CheckConstraint, Date, DateTime, ForeignKey, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base

# What the person did; one action is one change, however many moves it took.
CHANGE_KINDS = ("assign", "move", "cover", "auto_assign")


class BudgetChange(Base):
    __tablename__ = "budget_changes"
    __table_args__ = (
        CheckConstraint(
            "kind IN ('assign', 'move', 'cover', 'auto_assign')", name="ck_budget_changes_kind"
        ),
    )

    id: Mapped[str] = mapped_column(
        UUID(as_uuid=False), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    plan_id: Mapped[str] = mapped_column(
        UUID(as_uuid=False), ForeignKey("plans.id", ondelete="CASCADE"), nullable=False, index=True
    )
    # Who made it; only they can undo or redo it.
    created_by: Mapped[str | None] = mapped_column(
        UUID(as_uuid=False), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    kind: Mapped[str] = mapped_column(Text, nullable=False)
    # The budget month it changed (first of the month).
    month: Mapped[date] = mapped_column(Date, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(UTC), index=True
    )
    # Set while it's undone; a redo clears it.
    undone_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    moves: Mapped[list[BudgetMove]] = relationship(
        back_populates="change", cascade="all, delete-orphan", order_by="BudgetMove.position"
    )


class BudgetMove(Base):
    __tablename__ = "budget_moves"
    __table_args__ = (
        CheckConstraint("amount > 0", name="ck_budget_moves_amount_positive"),
        CheckConstraint(
            "from_category_id IS NOT NULL OR to_category_id IS NOT NULL",
            name="ck_budget_moves_has_a_category",
        ),
    )

    id: Mapped[str] = mapped_column(
        UUID(as_uuid=False), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    change_id: Mapped[str] = mapped_column(
        UUID(as_uuid=False),
        ForeignKey("budget_changes.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    # Its order within the change.
    position: Mapped[int] = mapped_column(nullable=False, default=0)
    # Null: Ready to Assign.
    from_category_id: Mapped[str | None] = mapped_column(
        UUID(as_uuid=False), ForeignKey("categories.id", ondelete="CASCADE"), nullable=True
    )
    to_category_id: Mapped[str | None] = mapped_column(
        UUID(as_uuid=False), ForeignKey("categories.id", ondelete="CASCADE"), nullable=True
    )
    amount: Mapped[int] = mapped_column(BigInteger, nullable=False)  # milliunits

    change: Mapped[BudgetChange] = relationship(back_populates="moves")
