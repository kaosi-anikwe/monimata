# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Plan currency

Revision ID: e3a7c5b91f42
Revises: 9d2f4b6a8c31
Create Date: 2026-12-20 21:00:00.000000

A plan has one currency, chosen at the end of onboarding; every
amount in it is that currency's minor units. Existing plans are naira.
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "e3a7c5b91f42"
down_revision: str | None = "9d2f4b6a8c31"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "plans",
        sa.Column("currency", sa.String(3), nullable=False, server_default="NGN"),
    )


def downgrade() -> None:
    op.drop_column("plans", "currency")
