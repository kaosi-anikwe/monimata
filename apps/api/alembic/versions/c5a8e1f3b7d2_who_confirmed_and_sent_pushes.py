# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Who confirmed a transaction, and the pushes that may still be on a phone

Revision ID: c5a8e1f3b7d2
Revises: b2e6d9a4c7f1
Create Date: 2026-12-27 18:00:00.000000

Whatever was confirmed so far was confirmed by its plan's owner: until now
nobody else could be in a plan.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID

from alembic import op

revision: str = "c5a8e1f3b7d2"
down_revision: str | None = "b2e6d9a4c7f1"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "transactions",
        sa.Column(
            "confirmed_by",
            UUID(as_uuid=False),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
    )
    op.execute(
        """
        UPDATE transactions SET confirmed_by = plan_members.user_id
        FROM plan_members
        WHERE plan_members.plan_id = transactions.plan_id
          AND plan_members.role = 'owner'
          AND transactions.confirmed_at IS NOT NULL
        """
    )
    op.create_table(
        "sent_pushes",
        sa.Column("transaction_id", UUID(as_uuid=False), primary_key=True),
        sa.Column(
            "user_id",
            UUID(as_uuid=False),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("sent_pushes")
    op.drop_column("transactions", "confirmed_by")
