# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Onboarding answers aren't kept

Revision ID: a4d7e2c9f1b6
Revises: c5a8e1f3b7d2
Create Date: 2026-12-29 17:00:00.000000

Nothing read them once they had built the plan. The answers already saved are
deleted for good: going back makes the table again, empty.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "a4d7e2c9f1b6"
down_revision: str | None = "c5a8e1f3b7d2"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.drop_index(op.f("ix_onboarding_answers_user_id"), table_name="onboarding_answers")
    op.drop_table("onboarding_answers")


def downgrade() -> None:
    op.create_table(
        "onboarding_answers",
        sa.Column("id", postgresql.UUID(as_uuid=False), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=False), nullable=False),
        sa.Column("plan_id", postgresql.UUID(as_uuid=False), nullable=True),
        sa.Column("answers", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["plan_id"], ["plans.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_onboarding_answers_user_id"), "onboarding_answers", ["user_id"], unique=False
    )
