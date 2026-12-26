# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Amounts in milliunits

Revision ID: f8b2d4e6a1c3
Revises: e3a7c5b91f42
Create Date: 2026-12-20 22:00:00.000000

Every amount was a count of kobo (hundredths); it becomes a count of
milliunits (thousandths), as YNAB stores money. One scale fits every
currency, whatever its decimals, so a plan's currency can change without
rescaling (app/core/money.py). Existing amounts are naira, so each is
multiplied by 10, including the money thresholds in nudge rules and the
amounts kept in nudges' context.
"""

import json
from collections.abc import Sequence
from typing import Any

import sqlalchemy as sa

from alembic import op

revision: str = "f8b2d4e6a1c3"
down_revision: str | None = "e3a7c5b91f42"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_COLUMNS = [
    ("budget_months", "assigned"),
    ("bank_accounts", "balance"),
    ("bank_accounts", "starting_balance"),
    ("transactions", "amount"),
    ("transactions", "balance_after"),
    ("transaction_splits", "amount"),
    ("category_targets", "target_amount"),
]

# DSL facts that hold money (docs/NUDGE_DSL.md).
_MONEY_FACTS = {"tx.amt", "cat.amt", "cat.spent", "cat.rem"}

# Nudge context keys: old name → new name.
_CONTEXT_KEYS = {
    "amount_kobo": "amount",
    "budget_amount_kobo": "budget_amount",
    "budget_remaining_kobo": "budget_remaining",
}


def _scale(value: Any, up: bool) -> Any:
    """×10 (or ÷10) every number in a value or list of values."""
    if isinstance(value, list):
        return [_scale(v, up) for v in value]
    if isinstance(value, bool) or not isinstance(value, int | float):
        return value
    if up:
        return value * 10
    scaled = value / 10
    return int(scaled) if scaled.is_integer() else scaled


def _scale_conds(node: Any, up: bool) -> Any:
    """Scales the value of every comparison on a money fact."""
    if isinstance(node, dict):
        out = {k: _scale_conds(v, up) for k, v in node.items()}
        if out.get("fact") in _MONEY_FACTS and "val" in out:
            out["val"] = _scale(out["val"], up)
        return out
    if isinstance(node, list):
        return [_scale_conds(v, up) for v in node]
    return node


def _rescale(factor: int, *, up: bool) -> None:
    conn = op.get_bind()
    sign = "*" if up else "/"
    for table, column in _COLUMNS:
        op.execute(f"UPDATE {table} SET {column} = {column} {sign} {factor}")
    op.execute(
        "UPDATE recurring_rules SET template = jsonb_set(template, '{amount}', "
        f"to_jsonb((template->>'amount')::bigint {sign} {factor})) "
        "WHERE template ? 'amount'"
    )

    rules = conn.execute(sa.text("SELECT id, conds FROM nudge_rules")).fetchall()
    for rule_id, conds in rules:
        conn.execute(
            sa.text("UPDATE nudge_rules SET conds = CAST(:c AS jsonb) WHERE id = :id"),
            {"c": json.dumps(_scale_conds(conds, up)), "id": rule_id},
        )

    names = _CONTEXT_KEYS if up else {v: k for k, v in _CONTEXT_KEYS.items()}
    nudges = conn.execute(
        sa.text("SELECT id, context FROM nudges WHERE context IS NOT NULL")
    ).fetchall()
    for nudge_id, context in nudges:
        if not isinstance(context, dict):
            continue
        changed = dict(context)
        for old, new in names.items():
            if old in changed:
                value = changed.pop(old)
                if isinstance(value, int):
                    value = value * factor if up else value // factor
                changed[new] = value
        if changed != context:
            conn.execute(
                sa.text("UPDATE nudges SET context = CAST(:c AS jsonb) WHERE id = :id"),
                {"c": json.dumps(changed), "id": nudge_id},
            )


def upgrade() -> None:
    _rescale(10, up=True)


def downgrade() -> None:
    _rescale(10, up=False)
