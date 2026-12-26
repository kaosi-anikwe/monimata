# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Review: choices, Merchants and Category Kinds

Revision ID: a7c3e9f1b5d2
Revises: e6b1f4a9c2d8
Create Date: 2026-12-25 12:00:00.000000

Transactions keep who they were with and when the user confirmed them. The
user's rules are kept by Merchant, and Categories know what they're for, so
renaming one doesn't stop its Merchants finding it.

``merchant`` starts as the cleaned Description. ``scripts.refresh_merchants``,
which runs after this, works it out properly and the rules from it.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "a7c3e9f1b5d2"
down_revision: str | None = "e6b1f4a9c2d8"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# The names MoniMata has given Categories, and what each is for.
KINDS = {
    "rent": ["rent", "rent / housing"],
    "electricity": ["electricity"],
    "internet": ["internet & data", "airtime & data"],
    "bank_charges": ["bank charges"],
    "utilities": ["water & waste", "water"],
    "groceries": ["groceries", "food & groceries"],
    "fuel": ["fuel"],
    "car_maintenance": ["car maintenance"],
    "ride_hailing": ["bolt or uber"],
    "transport": ["transport"],
    "health": ["health", "health & pharmacy"],
    "shopping": ["shopping"],
    "date_night": ["date night"],
    "school_fees": ["school fees"],
    "kids": ["kids"],
    "family_support": ["family support"],
    "pet_care": ["pet care"],
    "car_loan": ["car loan"],
    "student_loan": ["student loan"],
    "credit_card": ["credit card"],
    "personal_loan": ["personal loan", "loan repayment"],
    "owed_to_family": ["money owed to family"],
    "emergency_fund": ["emergency fund"],
    "something_big": ["something big"],
    "investments": ["savings & investments", "investments"],
    "guilt_free": ["guilt-free spending"],
    "eating_out": ["eating out"],
    "events": ["owambe & events"],
    "travel": ["travel"],
    "gifts": ["gifts"],
    "streaming": ["streaming", "subscriptions"],
    "gaming": ["gaming"],
    "hobbies": ["hobbies"],
    "beauty": ["hair & beauty"],
    "fashion": ["fashion", "clothing"],
    "gym": ["gym"],
    "betting": ["betting"],
}


def upgrade() -> None:
    op.add_column("transactions", sa.Column("merchant", sa.String(length=255), nullable=True))
    op.add_column(
        "transactions", sa.Column("confirmed_at", sa.DateTime(timezone=True), nullable=True)
    )
    for column in ("possible_refund", "not_transfer"):
        op.add_column(
            "transactions",
            sa.Column(column, sa.Boolean(), nullable=False, server_default=sa.text("false")),
        )
    op.execute(
        """
        UPDATE transactions
        SET merchant = left(
            lower(coalesce(nullif(cleaned_narration, ''), nullif(narration, ''))), 255
        )
        WHERE source <> 'system'
        """
    )
    # What the user chose or split. Categories with no source are from before
    # sources were kept, when only the user gave them.
    op.execute(
        """
        UPDATE transactions
        SET confirmed_at = updated_at
        WHERE is_split
           OR (category_id IS NOT NULL
               AND (categorization_source IS NULL OR categorization_source = 'manual'))
        """
    )
    op.create_index("ix_transactions_plan_merchant", "transactions", ["plan_id", "merchant"])

    op.add_column("categories", sa.Column("kind", sa.String(length=32), nullable=True))
    # A Plan has one of each: the first in its order, when two names mean the same.
    op.get_bind().execute(
        sa.text(
            """
            UPDATE categories c SET kind = first.kind
            FROM (
                SELECT DISTINCT ON (c.plan_id, names.kind) c.id, names.kind
                FROM categories c
                JOIN category_groups g ON g.id = c.group_id
                JOIN unnest(CAST(:names AS text[]), CAST(:kinds AS text[])) AS names(name, kind)
                  ON names.name = lower(trim(c.name))
                ORDER BY c.plan_id, names.kind, c.is_hidden, g.sort_order, c.sort_order
            ) first
            WHERE first.id = c.id
            """
        ),
        {
            "names": [name for names in KINDS.values() for name in names],
            "kinds": [kind for kind, names in KINDS.items() for _ in names],
        },
    )
    op.create_index(
        "uq_categories_plan_kind",
        "categories",
        ["plan_id", "kind"],
        unique=True,
        postgresql_where=sa.text("kind IS NOT NULL"),
    )

    op.drop_constraint(
        "uq_user_category_rule_plan_narration", "user_category_rules", type_="unique"
    )
    op.alter_column("user_category_rules", "cleaned_narration", new_column_name="merchant")
    op.create_unique_constraint(
        "uq_user_category_rule_plan_merchant", "user_category_rules", ["plan_id", "merchant"]
    )
    op.add_column(
        "user_category_rules",
        sa.Column("agreed", sa.Boolean(), nullable=False, server_default=sa.text("true")),
    )
    op.drop_column("user_category_rules", "hit_count")
    op.drop_column("user_category_rules", "last_triggered")

    op.create_table(
        "review_undos",
        sa.Column("id", postgresql.UUID(as_uuid=False), nullable=False),
        sa.Column("plan_id", postgresql.UUID(as_uuid=False), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=False), nullable=False),
        sa.Column("before", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["plan_id"], ["plans.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_review_undos_plan_id", "review_undos", ["plan_id"])


def downgrade() -> None:
    op.drop_table("review_undos")
    op.add_column(
        "user_category_rules",
        sa.Column(
            "last_triggered",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
    )
    op.add_column(
        "user_category_rules",
        sa.Column("hit_count", sa.Integer(), nullable=False, server_default="1"),
    )
    op.drop_column("user_category_rules", "agreed")
    op.drop_constraint("uq_user_category_rule_plan_merchant", "user_category_rules", type_="unique")
    op.alter_column("user_category_rules", "merchant", new_column_name="cleaned_narration")
    op.create_unique_constraint(
        "uq_user_category_rule_plan_narration",
        "user_category_rules",
        ["plan_id", "cleaned_narration"],
    )
    op.drop_index("uq_categories_plan_kind", table_name="categories")
    op.drop_column("categories", "kind")
    op.drop_index("ix_transactions_plan_merchant", table_name="transactions")
    for column in ("not_transfer", "possible_refund", "confirmed_at", "merchant"):
        op.drop_column("transactions", column)
