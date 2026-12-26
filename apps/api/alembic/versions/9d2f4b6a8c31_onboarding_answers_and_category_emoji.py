# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Onboarding answers and category emoji

Revision ID: 9d2f4b6a8c31
Revises: 7c4e9a2b5d10
Create Date: 2026-12-20 16:00:00.000000

Categories get the emoji the app shows beside their name. A plan made from
the onboarding questionnaire keeps the answers that shaped it.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "9d2f4b6a8c31"
down_revision: str | None = "7c4e9a2b5d10"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("categories", sa.Column("emoji", sa.Text(), nullable=True))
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


def downgrade() -> None:
    op.drop_index(op.f("ix_onboarding_answers_user_id"), table_name="onboarding_answers")
    op.drop_table("onboarding_answers")
    op.drop_column("categories", "emoji")
