# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Nudge rules gain a priority

Revision ID: a9c3e5f7b2d4
Revises: b4d1e7a9c2f6
Create Date: 2026-12-21 21:00:00.000000

One transaction raises at most one nudge, from the matching rule with the
highest priority. Existing rules get a priority from their group: spend
alerts first, then budget health, income, lifestyle pacing and streaks.
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "a9c3e5f7b2d4"
down_revision: str | None = "b4d1e7a9c2f6"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

BY_GROUP = {
    "spend_alerts": 80,
    "budget_health": 70,
    "income": 50,
    "lifestyle_pacing": 40,
    "streaks": 20,
}


def upgrade() -> None:
    op.add_column(
        "nudge_rules",
        sa.Column("priority", sa.Integer(), nullable=False, server_default="50"),
    )
    rules = sa.table("nudge_rules", sa.column("gid", sa.Text), sa.column("priority", sa.Integer))
    for gid, priority in BY_GROUP.items():
        op.execute(rules.update().where(rules.c.gid == gid).values(priority=priority))


def downgrade() -> None:
    op.drop_column("nudge_rules", "priority")
