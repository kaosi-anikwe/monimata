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

"""What an account holds, and how that compares with what its bank says.

An account's balance is every transaction that counts (ADR 0008); its starting
balance is one of them. History, from before the account started, is left out.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import Literal

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.bank_account import BankAccount
from app.models.transaction import Transaction, TransactionSource, counts_in_plan


def balances(db: Session, account_ids: list[str]) -> dict[str, int]:
    """Each account's balance. An account with no transactions isn't in it."""
    if not account_ids:
        return {}
    rows = (
        db.query(Transaction.account_id, func.sum(Transaction.amount))
        .join(BankAccount, BankAccount.id == Transaction.account_id)
        .filter(Transaction.account_id.in_(account_ids), counts_in_plan())
        .group_by(Transaction.account_id)
        .all()
    )
    return {str(a): int(total or 0) for a, total in rows}


def balance_at(db: Session, account: BankAccount, moment: datetime) -> int:
    """The account's balance once everything up to ``moment`` had happened."""
    return int(
        db.query(func.coalesce(func.sum(Transaction.amount), 0))
        .join(BankAccount, BankAccount.id == Transaction.account_id)
        .filter(Transaction.account_id == account.id, Transaction.date <= moment, counts_in_plan())
        .scalar()
    )


@dataclass
class BankWord:
    """The balance the bank last stated, and MoniMata's gap from it then."""

    balance: int
    at: datetime
    source: Literal["alert", "statement"]
    difference: int


def bank_word(db: Session, account: BankAccount) -> BankWord | None:
    """The later of the last alert's balance and the last statement's closing
    balance. None when neither was stated since the account started."""
    last = (
        db.query(Transaction)
        .filter(
            Transaction.account_id == account.id,
            Transaction.source == TransactionSource.bank_alert,
            Transaction.balance_after.isnot(None),
            Transaction.date >= account.starts_at,
        )
        .order_by(Transaction.date.desc(), Transaction.created_at.desc())
        .first()
    )
    closed_at = account.statement_balance_at
    if (
        account.statement_balance is not None
        and closed_at is not None
        and closed_at >= account.starts_at
        and (last is None or closed_at >= last.date)
    ):
        ours = balance_at(db, account, closed_at)
        return BankWord(
            account.statement_balance, closed_at, "statement", account.statement_balance - ours
        )
    if last is None or last.balance_after is None:
        return None
    # An alert states the balance after its own transaction, so ones at the
    # same moment that reached MoniMata later aren't in it.
    later = int(
        db.query(func.coalesce(func.sum(Transaction.amount), 0))
        .filter(
            Transaction.account_id == account.id,
            Transaction.date == last.date,
            Transaction.created_at > last.created_at,
        )
        .scalar()
    )
    ours = balance_at(db, account, last.date) - later
    return BankWord(last.balance_after, last.date, "alert", last.balance_after - ours)
