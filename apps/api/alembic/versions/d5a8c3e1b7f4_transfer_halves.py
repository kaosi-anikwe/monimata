# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Transfer halves MoniMata recorded

Revision ID: d5a8c3e1b7f4
Revises: c9e4b2d7f1a6
Create Date: 2026-12-23 20:00:00.000000

Marks the half of a Transfer that MoniMata wrote down before the bank reported
it. So far only closing an account has made Transfers, and it wrote both halves.
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "d5a8c3e1b7f4"
down_revision: str | None = "c9e4b2d7f1a6"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "transactions",
        sa.Column("recorded_half", sa.Boolean(), nullable=False, server_default=sa.text("false")),
    )
    op.execute(
        """
        UPDATE transactions SET recorded_half = true
        WHERE transfer_id IS NOT NULL AND source = 'manual' AND statement_ref IS NULL
        """
    )


def downgrade() -> None:
    op.drop_column("transactions", "recorded_half")
