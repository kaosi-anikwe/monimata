# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Held alerts and each account's alert status (7k)

Revision ID: b7d3f1a9c5e2
Revises: a4c8e2f6b9d1
Create Date: 2026-12-23
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "b7d3f1a9c5e2"
down_revision: str | None = "a4c8e2f6b9d1"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "users", sa.Column("forwarding_requested_at", sa.DateTime(timezone=True), nullable=True)
    )
    op.add_column(
        "bank_accounts", sa.Column("quiet_told_at", sa.DateTime(timezone=True), nullable=True)
    )
    op.create_table(
        "held_alerts",
        sa.Column("id", postgresql.UUID(as_uuid=False), primary_key=True),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=False),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("reason", sa.Text(), nullable=False),
        sa.Column("bank_slug", sa.Text(), nullable=False),
        sa.Column("account_last4", sa.Text(), nullable=True),
        sa.Column(
            "account_ids",
            postgresql.ARRAY(postgresql.UUID(as_uuid=False)),
            nullable=False,
        ),
        sa.Column("type", sa.Text(), nullable=False),
        sa.Column("amount", sa.BigInteger(), nullable=False),
        sa.Column("balance_after", sa.BigInteger(), nullable=True),
        sa.Column("currency", sa.Text(), nullable=False),
        sa.Column("narration", sa.Text(), nullable=False),
        sa.Column("external_ref", sa.Text(), nullable=True),
        sa.Column("date", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_held_alerts_user_id", "held_alerts", ["user_id"])


def downgrade() -> None:
    op.drop_index("ix_held_alerts_user_id", table_name="held_alerts")
    op.drop_table("held_alerts")
    op.drop_column("bank_accounts", "quiet_told_at")
    op.drop_column("users", "forwarding_requested_at")
