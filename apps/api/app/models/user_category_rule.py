# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""UserCategoryRule — where the user files a Merchant.

Worked out from the choices that stand (``categorization.rules``), one row per
plan and Merchant. Its Merchant is also what the vector and heuristic tiers
compare new ones with.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from pgvector.sqlalchemy import Vector
from sqlalchemy import Boolean, DateTime, ForeignKey, String, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class UserCategoryRule(Base):
    __tablename__ = "user_category_rules"
    __table_args__ = (
        UniqueConstraint(
            "plan_id",
            "merchant",
            name="uq_user_category_rule_plan_merchant",
        ),
    )

    id: Mapped[str] = mapped_column(
        UUID(as_uuid=False), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    plan_id: Mapped[str] = mapped_column(
        UUID(as_uuid=False),
        ForeignKey("plans.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    # What its Transactions share (``Transaction.merchant``).
    merchant: Mapped[str] = mapped_column(String(255), nullable=False)
    # The Category of the latest choice.
    category_id: Mapped[str] = mapped_column(
        UUID(as_uuid=False), ForeignKey("categories.id", ondelete="CASCADE"), nullable=False
    )
    # Whether every choice was that one, so the next is filed without asking.
    agreed: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default=text("true")
    )
    # 384-dim embedding of the Merchant produced by all-MiniLM-L6-v2.
    # NULL until the Celery embed_category_rule task has run after rule creation.
    embedding: Mapped[list[float] | None] = mapped_column(Vector(384), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(UTC),
    )
