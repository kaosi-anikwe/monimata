# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Signs that alerts arrive

Revision ID: d9c4a7e1b3f5
Revises: a4d7e2c9f1b6
Create Date: 2026-12-29 21:30:00.000000

An account said its alerts weren't set up while the bank's statements came
through the same forwarding, or while a statement had already brought
everything its alerts were about. Empty until the next email.
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "d9c4a7e1b3f5"
down_revision: str | None = "a4d7e2c9f1b6"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "users", sa.Column("forwarding_worked_at", sa.DateTime(timezone=True), nullable=True)
    )
    op.add_column(
        "bank_accounts", sa.Column("known_alert_at", sa.DateTime(timezone=True), nullable=True)
    )


def downgrade() -> None:
    op.drop_column("bank_accounts", "known_alert_at")
    op.drop_column("users", "forwarding_worked_at")
