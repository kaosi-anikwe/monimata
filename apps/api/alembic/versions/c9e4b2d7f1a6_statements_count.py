# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Statements count: when an account starts and what a statement settled

Revision ID: c9e4b2d7f1a6
Revises: b7d3f1a9c5e2
Create Date: 2026-12-23 18:00:00.000000

An account now starts at a moment, not a day, so what happened earlier that
day stays in its starting balance. The starting balance is a transaction like
any other: the old column, and what came before the start, are folded into one
so every balance stays as it was.

A transaction a statement lists carries the statement's reference. OPay's
zero-amount "closing balance" rows become the account's statement balance.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID

from alembic import op

revision: str = "c9e4b2d7f1a6"
down_revision: str | None = "b7d3f1a9c5e2"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TZ = sa.DateTime(timezone=True)


def upgrade() -> None:
    op.add_column("bank_accounts", sa.Column("starts_at", TZ, nullable=True))
    op.add_column("bank_accounts", sa.Column("statement_balance", sa.BigInteger(), nullable=True))
    op.add_column("bank_accounts", sa.Column("statement_balance_at", TZ, nullable=True))
    op.add_column("bank_accounts", sa.Column("statement_reading_at", TZ, nullable=True))
    op.add_column("transactions", sa.Column("statement_ref", sa.Text(), nullable=True))
    op.add_column(
        "transactions",
        sa.Column(
            "possible_duplicate_of",
            UUID(as_uuid=False),
            sa.ForeignKey("transactions.id", ondelete="SET NULL"),
            nullable=True,
        ),
    )

    # Accounts start when their starting balance was recorded, or when their
    # Start Date began.
    op.execute(
        """
        UPDATE bank_accounts a SET starts_at = COALESCE(
            (SELECT min(t.date) FROM transactions t
             WHERE t.account_id = a.id AND t.source = 'manual'
               AND t.narration = 'Starting balance'
               AND (t.date AT TIME ZONE 'Africa/Lagos')::date = a.start_date),
            a.start_date::timestamp AT TIME ZONE 'Africa/Lagos')
        """
    )
    op.alter_column("bank_accounts", "starts_at", nullable=False)

    op.execute(
        """
        UPDATE bank_accounts a
        SET statement_balance = t.balance_after, statement_balance_at = t.date
        FROM transactions t
        WHERE t.account_id = a.id AND t.external_ref LIKE 'opay-owealth-closing-%'
        """
    )
    op.execute("DELETE FROM transactions WHERE external_ref LIKE 'opay-owealth-closing-%'")

    op.execute(
        """
        INSERT INTO transactions (
            id, plan_id, account_id, date, amount, narration, cleaned_narration, type,
            is_split, source, category_confidence, created_at, updated_at)
        SELECT gen_random_uuid(), x.plan_id, x.id, x.starts_at, x.amount, 'Starting balance',
               'starting balance', CASE WHEN x.amount < 0 THEN 'debit' ELSE 'credit' END,
               false, 'manual', 0, now(), now()
        FROM (
            SELECT a.id, a.plan_id, a.starts_at,
                   a.starting_balance + COALESCE((
                       SELECT sum(t.amount) FROM transactions t
                       WHERE t.account_id = a.id AND NOT (
                           t.date >= a.starts_at
                           OR (t.source = 'manual'
                               AND (t.date AT TIME ZONE 'Africa/Lagos')::date >= a.start_date))
                   ), 0) AS amount
            FROM bank_accounts a
        ) x
        WHERE x.amount <> 0
        """
    )
    op.drop_column("bank_accounts", "starting_balance")
    op.drop_column("bank_accounts", "start_date")

    op.execute(
        "UPDATE transactions SET statement_ref = COALESCE(external_ref, 'row-' || id::text)"
        " WHERE source = 'statement'"
    )
    # References MoniMata made aren't the bank's.
    op.execute("UPDATE transactions SET external_ref = NULL WHERE external_ref LIKE 'firstbank-%'")
    op.create_index(
        "uq_transactions_account_statement_ref",
        "transactions",
        ["account_id", "statement_ref"],
        unique=True,
        postgresql_where=sa.text("statement_ref IS NOT NULL"),
    )


def downgrade() -> None:
    op.drop_index("uq_transactions_account_statement_ref", table_name="transactions")
    op.drop_column("transactions", "possible_duplicate_of")
    op.drop_column("transactions", "statement_ref")
    op.add_column("bank_accounts", sa.Column("start_date", sa.Date(), nullable=True))
    op.execute(
        "UPDATE bank_accounts SET start_date = (starts_at AT TIME ZONE 'Africa/Lagos')::date"
    )
    op.alter_column("bank_accounts", "start_date", nullable=False)
    op.add_column(
        "bank_accounts",
        sa.Column("starting_balance", sa.BigInteger(), nullable=False, server_default="0"),
    )
    op.drop_column("bank_accounts", "statement_reading_at")
    op.drop_column("bank_accounts", "statement_balance_at")
    op.drop_column("bank_accounts", "statement_balance")
    op.drop_column("bank_accounts", "starts_at")
