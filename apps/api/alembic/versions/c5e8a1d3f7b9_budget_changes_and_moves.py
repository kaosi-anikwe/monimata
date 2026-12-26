# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Budget changes and moves: the history of money moving, with undo

Revision ID: c5e8a1d3f7b9
Revises: a9c3e5f7b2d4
Create Date: 2026-12-21 23:00:00.000000

Every change to a category's Assigned is a change made of moves, so
Recent moves can list it and its author can undo and redo it. The
history starts empty: amounts assigned before it have no moves.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID

from alembic import op

revision: str = "c5e8a1d3f7b9"
down_revision: str | None = "a9c3e5f7b2d4"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "budget_changes",
        sa.Column("id", UUID(as_uuid=False), primary_key=True),
        sa.Column(
            "plan_id",
            UUID(as_uuid=False),
            sa.ForeignKey("plans.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "created_by",
            UUID(as_uuid=False),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("kind", sa.Text(), nullable=False),
        sa.Column("month", sa.Date(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("undone_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "kind IN ('assign', 'move', 'cover', 'auto_assign')", name="ck_budget_changes_kind"
        ),
    )
    op.create_index("ix_budget_changes_plan_id", "budget_changes", ["plan_id"])
    op.create_index("ix_budget_changes_created_at", "budget_changes", ["created_at"])
    op.create_table(
        "budget_moves",
        sa.Column("id", UUID(as_uuid=False), primary_key=True),
        sa.Column(
            "change_id",
            UUID(as_uuid=False),
            sa.ForeignKey("budget_changes.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column(
            "from_category_id",
            UUID(as_uuid=False),
            sa.ForeignKey("categories.id", ondelete="CASCADE"),
            nullable=True,
        ),
        sa.Column(
            "to_category_id",
            UUID(as_uuid=False),
            sa.ForeignKey("categories.id", ondelete="CASCADE"),
            nullable=True,
        ),
        sa.Column("amount", sa.BigInteger(), nullable=False),
        sa.CheckConstraint("amount > 0", name="ck_budget_moves_amount_positive"),
        sa.CheckConstraint(
            "from_category_id IS NOT NULL OR to_category_id IS NOT NULL",
            name="ck_budget_moves_has_a_category",
        ),
    )
    op.create_index("ix_budget_moves_change_id", "budget_moves", ["change_id"])


def downgrade() -> None:
    op.drop_table("budget_moves")
    op.drop_table("budget_changes")
