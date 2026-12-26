# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""One AI key per user

Revision ID: d2f6b8c4a1e7
Revises: c7e1a5d9b3f2
Create Date: 2026-12-25 23:00:00.000000

Each user keeps the key that was in use, or their latest. The table of tokens
per transaction goes: the provider's own page has that, and the key counts what
it filed this month. So do the updates that only the old "run it now" sent.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "d2f6b8c4a1e7"
down_revision: str | None = "c7e1a5d9b3f2"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "ai_keys",
        sa.Column("user_id", postgresql.UUID(as_uuid=False), nullable=False),
        sa.Column("provider", sa.String(length=20), nullable=False),
        sa.Column("encrypted_key", sa.Text(), nullable=False),
        sa.Column("problem", sa.String(length=20), nullable=True),
        sa.Column("added_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("filed", sa.Integer(), nullable=False),
        sa.Column("filed_month", sa.Date(), nullable=True),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("user_id"),
    )
    op.execute(
        """
        INSERT INTO ai_keys (user_id, provider, encrypted_key, problem, added_at, filed)
        SELECT DISTINCT ON (user_id)
            user_id, provider, encrypted_api_key,
            CASE WHEN is_active THEN NULL ELSE 'refused' END, created_at, 0
        FROM user_ai_credentials
        ORDER BY user_id, is_active DESC, created_at DESC
        """
    )
    op.drop_table("user_ai_credentials")
    op.drop_table("user_ai_usage_logs")
    op.execute(
        "DELETE FROM nudges WHERE trigger_type IN "
        "('llm_categorization_complete', 'llm_categorization_failed')"
    )


def downgrade() -> None:
    op.create_table(
        "user_ai_usage_logs",
        sa.Column("id", postgresql.UUID(as_uuid=False), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=False), nullable=False),
        sa.Column("transaction_id", postgresql.UUID(as_uuid=False), nullable=False),
        sa.Column("provider", sa.String(length=20), nullable=False),
        sa.Column("prompt_tokens", sa.Integer(), nullable=False),
        sa.Column("completion_tokens", sa.Integer(), nullable=False),
        sa.Column("timestamp", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["transaction_id"], ["transactions.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_user_ai_usage_logs_user_ts", "user_ai_usage_logs", ["user_id", "timestamp"])
    op.create_table(
        "user_ai_credentials",
        sa.Column("id", postgresql.UUID(as_uuid=False), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=False), nullable=False),
        sa.Column("provider", sa.String(length=20), nullable=False),
        sa.Column("encrypted_api_key", sa.Text(), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.execute(
        """
        INSERT INTO user_ai_credentials
            (id, user_id, provider, encrypted_api_key, is_active, created_at)
        SELECT gen_random_uuid(), user_id, provider, encrypted_key,
            problem IS DISTINCT FROM 'refused', added_at
        FROM ai_keys
        """
    )
    op.drop_table("ai_keys")
