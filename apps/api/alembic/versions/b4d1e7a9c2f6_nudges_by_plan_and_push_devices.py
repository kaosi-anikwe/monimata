# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Nudges by plan, rules by currency and voice, push devices

Revision ID: b4d1e7a9c2f6
Revises: f8b2d4e6a1c3
Create Date: 2026-12-21 09:00:00.000000

- A nudge belongs to the plan it is about; updates about the account,
  not a plan, have none.
- A rule's money thresholds are in its own currency (ADR 0006), and its
  templates come in a formal and a Pidgin voice. Existing templates
  become the formal voice.
- Push tokens move to ``push_devices``, one row per phone, with the
  phone's time zone for quiet hours and daily limits. The auth hub owns
  ``users`` and drops ``users.expo_push_token`` in its own migration; tokens
  still there are copied across first.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID

from alembic import op

revision: str = "b4d1e7a9c2f6"
down_revision: str | None = "f8b2d4e6a1c3"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "nudges",
        sa.Column(
            "plan_id",
            UUID(as_uuid=False),
            sa.ForeignKey("plans.id", ondelete="CASCADE"),
            nullable=True,
        ),
    )
    op.create_index("ix_nudges_user_created", "nudges", ["user_id", "created_at"])
    # A DSL nudge's category tells its plan.
    op.execute(
        """
        UPDATE nudges SET plan_id = categories.plan_id
        FROM categories WHERE categories.id = nudges.category_id
        """
    )

    op.add_column(
        "nudge_rules",
        sa.Column("currency", sa.String(3), nullable=False, server_default="NGN"),
    )
    op.execute(
        """
        UPDATE nudge_rules
        SET action = jsonb_set(action, '{tmpls}', jsonb_build_object('formal', action->'tmpls'))
        WHERE jsonb_typeof(action->'tmpls') = 'array'
        """
    )

    op.create_table(
        "push_devices",
        sa.Column("token", sa.Text(), primary_key=True),
        sa.Column(
            "user_id",
            UUID(as_uuid=False),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
            index=True,
        ),
        sa.Column("platform", sa.String(16), nullable=False),
        sa.Column("time_zone", sa.Text(), nullable=False, server_default="Africa/Lagos"),
        sa.Column(
            "last_seen_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )
    has_token = (
        op.get_bind()
        .execute(
            sa.text(
                """
            SELECT 1 FROM information_schema.columns
            WHERE table_name = 'users' AND column_name = 'expo_push_token'
            """
            )
        )
        .scalar()
    )
    if has_token:
        op.execute(
            """
            INSERT INTO push_devices (token, user_id, platform)
            SELECT DISTINCT ON (expo_push_token) expo_push_token, id, 'unknown'
            FROM users WHERE expo_push_token IS NOT NULL
            ON CONFLICT DO NOTHING
            """
        )


def downgrade() -> None:
    op.drop_table("push_devices")
    op.execute(
        """
        UPDATE nudge_rules
        SET action = jsonb_set(action, '{tmpls}', action->'tmpls'->'formal')
        WHERE jsonb_typeof(action->'tmpls') = 'object'
        """
    )
    op.drop_column("nudge_rules", "currency")
    op.drop_index("ix_nudges_user_created", table_name="nudges")
    op.drop_column("nudges", "plan_id")
