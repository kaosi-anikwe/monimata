# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Fresh start: an account's first Start Date

Revision ID: a9d4c7e2f6b1
Revises: d2f6b8c4a1e7
Create Date: 2026-12-26 12:00:00.000000

A fresh start moves every account's Start Date. The first one stays, so Net
worth still knows what the account held before.
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "a9d4c7e2f6b1"
down_revision: str | None = "d2f6b8c4a1e7"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "bank_accounts", sa.Column("first_starts_at", sa.DateTime(timezone=True), nullable=True)
    )


def downgrade() -> None:
    op.drop_column("bank_accounts", "first_starts_at")
