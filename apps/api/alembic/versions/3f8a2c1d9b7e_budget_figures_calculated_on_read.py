# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Calculate budget figures on read: drop stored activity and carry

Revision ID: 3f8a2c1d9b7e
Revises: c06ab866a5ea
Create Date: 2026-12-20 12:00:00.000000

budget_months keeps only Assigned; app.services.budget_engine calculates
Activity, Available and Ready to Assign. The engine subtracts last month's
cash overspending from Ready to Assign itself, so the synthetic "Overspend
Deduction" transactions the old month rollover inserted are deleted. They
never moved an account balance.

Downgrade restores the columns as zeros: the old stored figures are not
recoverable.
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "3f8a2c1d9b7e"
down_revision: str | None = "c06ab866a5ea"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        "DELETE FROM transactions "
        "WHERE source = 'system' AND narration = 'Overspend Deduction' AND category_id IS NULL"
    )
    op.drop_column("budget_months", "activity")
    op.drop_column("budget_months", "carried_over")


def downgrade() -> None:
    for name in ("carried_over", "activity"):
        op.add_column(
            "budget_months",
            sa.Column(name, sa.BigInteger(), nullable=False, server_default=sa.text("0")),
        )
