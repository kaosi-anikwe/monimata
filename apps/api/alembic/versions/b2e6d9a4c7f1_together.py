# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""MoniMata Together: invites, whose account it is, and lapses told once

Revision ID: b2e6d9a4c7f1
Revises: a9d4c7e2f6b1
Create Date: 2026-12-27 12:00:00.000000

Every account so far was added by its plan's owner: until now nobody else could
be in a plan.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID

from alembic import op

revision: str = "b2e6d9a4c7f1"
down_revision: str | None = "a9d4c7e2f6b1"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TZ = sa.DateTime(timezone=True)


def _user(column: str, ondelete: str) -> sa.Column:
    return sa.Column(
        column, UUID(as_uuid=False), sa.ForeignKey("users.id", ondelete=ondelete), nullable=True
    )


def upgrade() -> None:
    op.add_column("plans", sa.Column("lapse_told_at", TZ, nullable=True))
    op.add_column("bank_accounts", _user("added_by", "SET NULL"))
    op.execute(
        """
        UPDATE bank_accounts SET added_by = plan_members.user_id
        FROM plan_members
        WHERE plan_members.plan_id = bank_accounts.plan_id AND plan_members.role = 'owner'
        """
    )
    op.create_table(
        "plan_invites",
        sa.Column("id", UUID(as_uuid=False), primary_key=True),
        sa.Column(
            "plan_id",
            UUID(as_uuid=False),
            sa.ForeignKey("plans.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("code", sa.String(32), nullable=False, unique=True),
        _user("user_id", "CASCADE"),
        sa.Column("expires_at", TZ, nullable=False),
        _user("accepted_by", "CASCADE"),
        sa.Column("created_at", TZ, nullable=False),
    )
    op.create_index("ix_plan_invites_plan_id", "plan_invites", ["plan_id"])


def downgrade() -> None:
    op.drop_table("plan_invites")
    op.drop_column("bank_accounts", "added_by")
    op.drop_column("plans", "lapse_told_at")
