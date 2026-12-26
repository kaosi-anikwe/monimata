# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Budget data belongs to a Plan (ADR 0005)

Revision ID: 7c4e9a2b5d10
Revises: 3f8a2c1d9b7e
Create Date: 2026-12-20 18:00:00.000000

Adds plans and plan_members. Every existing user gets one plan, "My plan",
as its owner, and their budget data moves into it: bank_accounts,
category_groups, categories, budget_months, recurring_rules and
user_category_rules are re-keyed from user_id to plan_id; transactions get
plan_id and keep the user as created_by.

Also drops narration_category_map, which nothing reads or writes, and lets
deleting a plan clear nudges' references to its categories.
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "7c4e9a2b5d10"
down_revision: str | None = "3f8a2c1d9b7e"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# Tables re-keyed from user_id to plan_id. transactions is handled apart.
REKEYED = (
    "bank_accounts",
    "category_groups",
    "categories",
    "budget_months",
    "recurring_rules",
    "user_category_rules",
)

planrole = sa.Enum("owner", "member", name="planrole")


def _add_plan_id(table: str) -> None:
    """Add plan_id, fill it from the user's plan, then make it required."""
    op.add_column(table, sa.Column("plan_id", sa.UUID(as_uuid=False), nullable=True))
    op.execute(f"UPDATE {table} t SET plan_id = p.id FROM plans p WHERE p.created_by = t.user_id")
    op.alter_column(table, "plan_id", nullable=False)
    op.create_foreign_key(
        f"{table}_plan_id_fkey", table, "plans", ["plan_id"], ["id"], ondelete="CASCADE"
    )
    op.create_index(f"ix_{table}_plan_id", table, ["plan_id"], unique=False)


def upgrade() -> None:
    op.create_table(
        "plans",
        sa.Column("id", sa.UUID(as_uuid=False), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("created_by", sa.UUID(as_uuid=False), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["created_by"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_table(
        "plan_members",
        sa.Column("id", sa.UUID(as_uuid=False), nullable=False),
        sa.Column("plan_id", sa.UUID(as_uuid=False), nullable=False),
        sa.Column("user_id", sa.UUID(as_uuid=False), nullable=False),
        sa.Column("role", planrole, nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["plan_id"], ["plans.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("plan_id", "user_id", name="uq_plan_members_plan_user"),
    )
    op.create_index("ix_plan_members_user_id", "plan_members", ["user_id"], unique=False)

    # One plan per existing user, owned by them.
    op.execute(
        "INSERT INTO plans (id, name, created_by, created_at, updated_at) "
        "SELECT gen_random_uuid(), 'My plan', u.id, now(), now() FROM users u"
    )
    op.execute(
        "INSERT INTO plan_members (id, plan_id, user_id, role, created_at) "
        "SELECT gen_random_uuid(), p.id, p.created_by, 'owner', now() FROM plans p"
    )

    for table in REKEYED:
        _add_plan_id(table)
        # Dropping user_id also drops its foreign key and the unique
        # constraints that include it; the plan versions are created below.
        op.drop_column(table, "user_id")

    _add_plan_id("transactions")
    op.add_column("transactions", sa.Column("created_by", sa.UUID(as_uuid=False), nullable=True))
    op.execute("UPDATE transactions SET created_by = user_id")
    op.create_foreign_key(
        "transactions_created_by_fkey",
        "transactions",
        "users",
        ["created_by"],
        ["id"],
        ondelete="SET NULL",
    )
    op.drop_column("transactions", "user_id")

    op.create_unique_constraint(
        "uq_budget_months_plan_cat_month", "budget_months", ["plan_id", "category_id", "month"]
    )
    op.create_unique_constraint(
        "uq_user_category_rule_plan_narration",
        "user_category_rules",
        ["plan_id", "cleaned_narration"],
    )

    op.drop_table("narration_category_map")

    # Nudges belong to a user and may name a category of a plan; deleting the
    # plan clears that reference instead of being blocked by it.
    op.drop_constraint("nudges_category_id_fkey", "nudges", type_="foreignkey")
    op.create_foreign_key(
        "nudges_category_id_fkey",
        "nudges",
        "categories",
        ["category_id"],
        ["id"],
        ondelete="SET NULL",
    )


def downgrade() -> None:
    op.drop_constraint("nudges_category_id_fkey", "nudges", type_="foreignkey")
    op.create_foreign_key(
        "nudges_category_id_fkey", "nudges", "categories", ["category_id"], ["id"]
    )

    op.create_table(
        "narration_category_map",
        sa.Column("id", sa.UUID(as_uuid=False), nullable=False),
        sa.Column("user_id", sa.UUID(as_uuid=False), nullable=False),
        sa.Column("narration_key", sa.Text(), nullable=False),
        sa.Column("category_id", sa.UUID(as_uuid=False), nullable=False),
        sa.Column("confidence", sa.Float(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["category_id"], ["categories.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", "narration_key", name="uq_narration_map_user_key"),
    )

    # Data goes back to each plan's owner. Plans without an owner (and their
    # data) cannot be represented per user and are deleted.
    op.execute(
        "DELETE FROM plans p WHERE NOT EXISTS (SELECT 1 FROM plan_members m "
        "WHERE m.plan_id = p.id AND m.role = 'owner')"
    )
    owner_of = (
        "(SELECT m.user_id FROM plan_members m WHERE m.plan_id = {t}.plan_id "
        "AND m.role = 'owner' ORDER BY m.created_at LIMIT 1)"
    )

    op.add_column("transactions", sa.Column("user_id", sa.UUID(as_uuid=False), nullable=True))
    op.execute(
        "UPDATE transactions SET user_id = COALESCE(created_by, "
        + owner_of.format(t="transactions")
        + ")"
    )
    op.drop_column("transactions", "created_by")
    tables = ("transactions", *REKEYED)
    for table in tables:
        if table != "transactions":
            op.add_column(table, sa.Column("user_id", sa.UUID(as_uuid=False), nullable=True))
            op.execute(f"UPDATE {table} SET user_id = {owner_of.format(t=table)}")
        op.alter_column(table, "user_id", nullable=False)
        op.create_foreign_key(
            f"{table}_user_id_fkey", table, "users", ["user_id"], ["id"], ondelete="CASCADE"
        )
        op.drop_index(f"ix_{table}_plan_id", table_name=table)
        op.drop_column(table, "plan_id")

    op.create_unique_constraint(
        "uq_budget_months_user_cat_month", "budget_months", ["user_id", "category_id", "month"]
    )
    op.create_unique_constraint(
        "uq_user_category_rule_user_narration",
        "user_category_rules",
        ["user_id", "cleaned_narration"],
    )

    op.drop_index("ix_plan_members_user_id", table_name="plan_members")
    op.drop_table("plan_members")
    op.drop_table("plans")
    planrole.drop(op.get_bind(), checkfirst=True)
