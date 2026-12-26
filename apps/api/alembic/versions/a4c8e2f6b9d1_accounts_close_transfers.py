# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Accounts: close and reopen, Start Date, notes, reconciled; Transfers

Revision ID: a4c8e2f6b9d1
Revises: e3f9a6c2d8b4
Create Date: 2026-12-23 12:00:00.000000

Closing replaces the soft delete: what was deleted is now closed, and
delete removes an account for good. Each account gets a Start Date,
a note and when it was last reconciled. Transactions gain the
id shared by a Transfer's two halves. Banks people ask for are counted
.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID

from alembic import op

revision: str = "a4c8e2f6b9d1"
down_revision: str | None = "e3f9a6c2d8b4"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("bank_accounts", sa.Column("note", sa.Text(), nullable=True))
    op.add_column("bank_accounts", sa.Column("start_date", sa.Date(), nullable=True))
    op.execute(
        "UPDATE bank_accounts SET start_date = (created_at AT TIME ZONE 'Africa/Lagos')::date"
    )
    op.alter_column("bank_accounts", "start_date", nullable=False)
    op.add_column(
        "bank_accounts", sa.Column("reconciled_at", sa.DateTime(timezone=True), nullable=True)
    )
    op.alter_column("bank_accounts", "deleted_at", new_column_name="closed_at")

    op.add_column("transactions", sa.Column("transfer_id", UUID(as_uuid=False), nullable=True))
    op.create_index("ix_transactions_transfer_id", "transactions", ["transfer_id"])

    op.create_table(
        "bank_requests",
        sa.Column("key", sa.Text(), primary_key=True),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("count", sa.Integer(), nullable=False),
        sa.Column("last_requested_at", sa.DateTime(timezone=True), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("bank_requests")
    op.drop_index("ix_transactions_transfer_id", table_name="transactions")
    op.drop_column("transactions", "transfer_id")
    op.alter_column("bank_accounts", "closed_at", new_column_name="deleted_at")
    op.drop_column("bank_accounts", "reconciled_at")
    op.drop_column("bank_accounts", "start_date")
    op.drop_column("bank_accounts", "note")
