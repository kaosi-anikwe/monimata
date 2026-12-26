# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Top Priorities and a target's reason

Revision ID: e3f9a6c2d8b4
Revises: d7a2c4e9b1f3
Create Date: 2026-12-22 18:00:00.000000

Each member of a plan keeps their own Top Priorities, and a target
can say why it exists.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID

from alembic import op

revision: str = "e3f9a6c2d8b4"
down_revision: str | None = "d7a2c4e9b1f3"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("category_targets", sa.Column("reason", sa.Text(), nullable=True))
    op.create_table(
        "top_priorities",
        sa.Column("id", UUID(as_uuid=False), primary_key=True),
        sa.Column(
            "plan_id",
            UUID(as_uuid=False),
            sa.ForeignKey("plans.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "user_id",
            UUID(as_uuid=False),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "category_id",
            UUID(as_uuid=False),
            sa.ForeignKey("categories.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("user_id", "category_id", name="uq_top_priorities_user_category"),
    )
    op.create_index("ix_top_priorities_plan_user", "top_priorities", ["plan_id", "user_id"])


def downgrade() -> None:
    op.drop_index("ix_top_priorities_plan_user", table_name="top_priorities")
    op.drop_table("top_priorities")
    op.drop_column("category_targets", "reason")
