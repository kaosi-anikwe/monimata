# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import Boolean, DateTime, Integer, String, Text
from sqlalchemy.dialects.postgresql import ARRAY, JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class NudgeRule(Base):
    __tablename__ = "nudge_rules"

    id: Mapped[str] = mapped_column(
        UUID(as_uuid=False), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    # Human-readable slug; also doubles as the DSL "id" field (unique).
    slug: Mapped[str] = mapped_column(Text, unique=True, nullable=False)
    # Push notification title. Empty string = caller falls back to the slug.
    title: Mapped[str] = mapped_column(Text, nullable=False, default="")
    # Group / family ID used for group-level rate limiting.
    gid: Mapped[str] = mapped_column(Text, nullable=False, index=True)
    active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    # Event types that trigger this rule e.g. ["debit_cat", "credit_cat"].
    evts: Mapped[list[str]] = mapped_column(ARRAY(Text), nullable=False)
    # How many days of historical transactions to look back for context hydration.
    days_back: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    # Root DSL conditions block: {"op": "AND"|"OR", "rules": [...]}
    conds: Mapped[dict] = mapped_column(JSONB, nullable=False)
    # The currency its money thresholds are in (ADR 0006). A rule that compares
    # amounts runs only for plans in this currency.
    currency: Mapped[str] = mapped_column(String(3), nullable=False, default="NGN")
    # 0-100. When one transaction matches several rules, only the highest
    # priority becomes a nudge.
    priority: Mapped[int] = mapped_column(Integer, nullable=False, default=50, server_default="50")
    # Output definition: {"tmpls": {"formal": [...], "pidgin": [...]}, "screen": ...}
    # (title lives in its own column). Pidgin is optional.
    action: Mapped[dict] = mapped_column(JSONB, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(UTC),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(UTC),
        onupdate=lambda: datetime.now(UTC),
    )
