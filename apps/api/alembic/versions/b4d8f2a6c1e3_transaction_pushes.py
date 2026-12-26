# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Transaction pushes and the nudge to review

Revision ID: b4d8f2a6c1e3
Revises: a7c3e9f1b5d2
Create Date: 2026-12-25 15:00:00.000000

A transaction's push isn't listed on the Nudges page, so the updates that were
go: each only repeated what the Transactions tab shows.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "b4d8f2a6c1e3"
down_revision: str | None = "a7c3e9f1b5d2"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "push_devices",
        sa.Column("hide_amounts", sa.Boolean(), nullable=False, server_default=sa.text("false")),
    )
    op.add_column(
        "users",
        sa.Column("review_nudges", sa.Integer(), nullable=False, server_default=sa.text("0")),
    )
    op.add_column("users", sa.Column("review_nudged_on", sa.Date(), nullable=True))
    op.create_table(
        "waiting_pushes",
        sa.Column("user_id", postgresql.UUID(as_uuid=False), nullable=False),
        sa.Column("transaction_id", postgresql.UUID(as_uuid=False), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["transaction_id"], ["transactions.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("user_id", "transaction_id"),
    )
    op.execute("DELETE FROM nudges WHERE trigger_type = 'transaction_received'")


def downgrade() -> None:
    op.drop_table("waiting_pushes")
    op.drop_column("users", "review_nudged_on")
    op.drop_column("users", "review_nudges")
    op.drop_column("push_devices", "hide_amounts")
