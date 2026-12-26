# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Repeats copy the latest transaction

Revision ID: e6b1f4a9c2d8
Revises: d5a8c3e1b7f4
Create Date: 2026-12-23 22:00:00.000000

A repeat keeps only its schedule: each new transaction copies the latest one
instead of a stored template. Marks the transactions a repeat adds before the
bank reports them.

Deletes repeats the new schedule has no word for (every N of something), ones
that were stopped, and ones with no transaction to copy. Their transactions stay.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "e6b1f4a9c2d8"
down_revision: str | None = "d5a8c3e1b7f4"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "transactions",
        sa.Column("from_repeat", sa.Boolean(), nullable=False, server_default=sa.text("false")),
    )
    op.execute(
        """
        DELETE FROM recurring_rules r
        WHERE NOT r.is_active OR r.interval <> 1 OR r.frequency = 'custom'
           OR NOT EXISTS (SELECT 1 FROM transactions t WHERE t.recurrence_id = r.id)
        """
    )
    op.add_column("recurring_rules", sa.Column("starts_on", sa.Date(), nullable=True))
    # A monthly one set for the 31st or the last day is counted from a January,
    # which has a 31st.
    op.execute(
        """
        UPDATE recurring_rules SET starts_on = CASE
            WHEN frequency = 'monthly' AND day_of_month IS NOT NULL THEN
                make_date(
                    extract(year FROM next_due)::int - 1, 1, coalesce(nullif(day_of_month, 0), 31)
                )
            ELSE next_due
        END
        """
    )
    op.alter_column("recurring_rules", "starts_on", nullable=False)
    for column in ("interval", "day_of_week", "day_of_month", "is_active", "template"):
        op.drop_column("recurring_rules", column)


def downgrade() -> None:
    op.add_column(
        "recurring_rules",
        sa.Column("interval", sa.Integer(), nullable=False, server_default="1"),
    )
    op.add_column("recurring_rules", sa.Column("day_of_week", sa.Integer(), nullable=True))
    op.add_column("recurring_rules", sa.Column("day_of_month", sa.Integer(), nullable=True))
    op.add_column(
        "recurring_rules",
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
    )
    op.add_column("recurring_rules", sa.Column("template", postgresql.JSONB(), nullable=True))
    op.execute(
        """
        UPDATE recurring_rules r SET
            day_of_month = CASE WHEN frequency = 'monthly' THEN extract(day FROM starts_on) END,
            template = (
                SELECT jsonb_build_object(
                    'account_id', t.account_id, 'amount', t.amount, 'narration', t.narration,
                    'type', t.type, 'category_id', t.category_id, 'memo', t.memo
                )
                FROM transactions t WHERE t.recurrence_id = r.id
                ORDER BY t.date DESC, t.created_at DESC LIMIT 1
            )
        """
    )
    op.execute("DELETE FROM recurring_rules WHERE template IS NULL")
    op.alter_column("recurring_rules", "template", nullable=False)
    op.alter_column("recurring_rules", "interval", server_default=None)
    op.alter_column("recurring_rules", "is_active", server_default=None)
    op.drop_column("recurring_rules", "starts_on")
    op.drop_column("transactions", "from_repeat")
