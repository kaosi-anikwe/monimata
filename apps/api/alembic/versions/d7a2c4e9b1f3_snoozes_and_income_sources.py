# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Snoozed targets and income sources

Revision ID: d7a2c4e9b1f3
Revises: c5e8a1d3f7b9
Create Date: 2026-12-22 12:00:00.000000

A target can be snoozed for a month, and a plan lists where its
money comes from each month.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID

from alembic import op

revision: str = "d7a2c4e9b1f3"
down_revision: str | None = "c5e8a1d3f7b9"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "category_snoozes",
        sa.Column("id", UUID(as_uuid=False), primary_key=True),
        sa.Column(
            "plan_id",
            UUID(as_uuid=False),
            sa.ForeignKey("plans.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "category_id",
            UUID(as_uuid=False),
            sa.ForeignKey("categories.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("month", sa.Date(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("category_id", "month", name="uq_category_snoozes_month"),
    )
    op.create_index("ix_category_snoozes_plan_id", "category_snoozes", ["plan_id"])

    op.create_table(
        "income_sources",
        sa.Column("id", UUID(as_uuid=False), primary_key=True),
        sa.Column(
            "plan_id",
            UUID(as_uuid=False),
            sa.ForeignKey("plans.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("amount", sa.BigInteger(), nullable=False),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("amount >= 0", name="ck_income_sources_amount"),
    )
    op.create_index("ix_income_sources_plan_id", "income_sources", ["plan_id"])


def downgrade() -> None:
    op.drop_index("ix_income_sources_plan_id", table_name="income_sources")
    op.drop_table("income_sources")
    op.drop_index("ix_category_snoozes_plan_id", table_name="category_snoozes")
    op.drop_table("category_snoozes")
