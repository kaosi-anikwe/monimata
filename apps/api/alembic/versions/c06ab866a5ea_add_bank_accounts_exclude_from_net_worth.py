# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Add bank_accounts.exclude_from_net_worth

Revision ID: c06ab866a5ea
Revises: 60c5ef36b5ef
Create Date: 2026-05-27 10:16:45.497693

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "c06ab866a5ea"
down_revision: str | None = "60c5ef36b5ef"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "bank_accounts",
        sa.Column(
            "exclude_from_net_worth",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
    )


def downgrade() -> None:
    op.drop_column("bank_accounts", "exclude_from_net_worth")
