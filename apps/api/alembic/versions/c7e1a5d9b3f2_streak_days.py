"""The Streak's days

Revision ID: c7e1a5d9b3f2
Revises: b4d8f2a6c1e3
Create Date: 2026-12-25 18:00:00.000000

Every Streak starts from zero: ``users.streak`` counted the days the auth hub
saw a sign-in, and the hub drops it in its own migration.

The daily limit on nudges goes from 3 to 5 for whoever still has the default.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "c7e1a5d9b3f2"
down_revision: str | None = "b4d8f2a6c1e3"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _daily_limit(old: int, new: int) -> None:
    op.execute(
        f"""
        UPDATE users
        SET nudge_settings = jsonb_set(nudge_settings, '{{fatigue_limit}}', '{new}')
        WHERE nudge_settings ->> 'fatigue_limit' = '{old}'
        """
    )


def upgrade() -> None:
    op.create_table(
        "streak_days",
        sa.Column("user_id", postgresql.UUID(as_uuid=False), nullable=False),
        sa.Column("day", sa.Date(), nullable=False),
        sa.Column("kind", sa.String(length=10), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("user_id", "day"),
    )
    _daily_limit(3, 5)


def downgrade() -> None:
    _daily_limit(5, 3)
    op.drop_table("streak_days")
