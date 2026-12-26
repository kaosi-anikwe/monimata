# MoniMata - zero-based budgeting for Nigerians
# Copyright (C) 2026  MoniMata Contributors
#
# This program is free software: you can redistribute it and/or modify
# it under the terms of the GNU Affero General Public License as published
# by the Free Software Foundation, either version 3 of the License, or
# (at your option) any later version.
#
# This program is distributed in the hope that it will be useful,
# but WITHOUT ANY WARRANTY; without even the implied warranty of
# MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
# GNU Affero General Public License for more details.
#
# You should have received a copy of the GNU Affero General Public License
# along with this program.  If not, see <https://www.gnu.org/licenses/>.

"""A plan's transactions as a spreadsheet, for the user to keep or take elsewhere."""

from __future__ import annotations

import csv
import io
from decimal import Decimal

from sqlalchemy.orm import Session, joinedload, selectinload

from app.core import clock
from app.core.currencies import DECIMALS
from app.core.money import MILLIUNITS
from app.models.category import Category
from app.models.transaction import Transaction, TransactionSplit

HEADER = (
    "Date",
    "Account",
    "Name",
    "Description",
    "Category group",
    "Category",
    "Transfer with",
    "Memo",
    "Amount",
    "Currency",
    "Counts in the plan",
)

# Money in without a category, as the app names where it goes.
READY_TO_ASSIGN = "Ready to Assign"


def _text(value: str | None) -> str:
    """A cell a spreadsheet shows and never runs. Whoever sends the user money
    chooses some of these words, and ``=…`` would be a formula."""
    value = value or ""
    return f"'{value}" if value.startswith(("=", "+", "-", "@", "\t", "\r")) else value


def _account(tx: Transaction) -> str:
    return tx.account.alias or tx.account.account_name


def _lines(tx: Transaction) -> list[TransactionSplit]:
    """A split one's lines, the largest first: they have no order of their own."""
    return sorted(tx.splits, key=lambda line: (-line.amount, line.category.name, line.id))


def transactions_csv(db: Session, plan_id: str, currency: str) -> str:
    """Every transaction, oldest first. A split one has a row for each line."""
    rows = (
        db.query(Transaction)
        .options(
            joinedload(Transaction.account),
            joinedload(Transaction.category).joinedload(Category.group),
            selectinload(Transaction.splits)
            .joinedload(TransactionSplit.category)
            .joinedload(Category.group),
        )
        .filter(Transaction.plan_id == plan_id)
        .order_by(Transaction.date, Transaction.created_at)
        .all()
    )
    halves: dict[str, dict[str, str]] = {}
    for tx in rows:
        if tx.transfer_id:
            halves.setdefault(tx.transfer_id, {})[tx.id] = _account(tx)

    out = io.StringIO()
    write = csv.writer(out).writerow
    write(HEADER)
    for tx in rows:
        others = halves.get(tx.transfer_id or "", {})
        other = next((name for i, name in others.items() if i != tx.id), "")
        sign = -1 if tx.type == "debit" else 1
        lines = (
            [(line.category, line.memo or tx.memo, sign * line.amount) for line in _lines(tx)]
            if tx.is_split
            else [(tx.category, tx.memo, tx.amount)]
        )
        for category, memo, amount in lines:
            assigns = category is None and not tx.transfer_id and tx.type == "credit"
            write(
                (
                    clock.local_date(tx.date).isoformat(),
                    _text(_account(tx)),
                    _text(tx.display_name),
                    _text(tx.narration),
                    _text(category.group.name if category else ""),
                    _text(category.name if category else READY_TO_ASSIGN if assigns else ""),
                    _text(other),
                    _text(memo),
                    f"{Decimal(amount) / MILLIUNITS:.{DECIMALS[currency]}f}",
                    currency,
                    "Yes" if tx.counts else "No",
                )
            )
    return out.getvalue()
