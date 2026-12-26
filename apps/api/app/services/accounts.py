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


"""What changes an account from more than one place: the transactions MoniMata
writes itself, and closing one."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy.orm import Session

from app.core import clock
from app.models.bank_account import BankAccount
from app.models.transaction import Transaction, TransactionSource
from app.services.balances import balances
from app.services.categorization import clean_narration
from app.services.recurring import stop_in_account


def record(
    db: Session,
    user_id: str,
    account: BankAccount,
    amount: int,
    narration: str,
    source: TransactionSource,
    transfer_id: str | None = None,
    date: datetime | None = None,
    recorded_half: bool = False,
) -> Transaction:
    """A transaction MoniMata writes itself: no category, so it counts in
    Ready to Assign unless it's half of a Transfer."""
    tx = Transaction(
        plan_id=account.plan_id,
        created_by=user_id,
        account_id=account.id,
        date=date or clock.now(),
        amount=amount,
        narration=narration,
        cleaned_narration=clean_narration(narration),
        type="credit" if amount > 0 else "debit",
        category_id=None,
        source=source,
        transfer_id=transfer_id,
        recorded_half=recorded_half,
    )
    db.add(tx)
    return tx


def close(db: Session, user_id: str, account: BankAccount, to: BankAccount | None = None) -> None:
    """Close an account, keeping its transactions. What's left moves to ``to``
    as a Transfer, or without it is recorded as an adjustment that leaves Ready
    to Assign. What repeats in it stops. Does not commit."""
    left = balances(db, [account.id]).get(account.id, 0)
    if left != 0 and to is not None:
        transfer_id = str(uuid.uuid4())
        for half, amount, narration in (
            (account, -left, f"Transfer to {to.alias or to.account_name}"),
            (to, left, f"Transfer from {account.alias or account.account_name}"),
        ):
            record(
                db,
                user_id,
                half,
                amount,
                narration,
                TransactionSource.manual,
                transfer_id,
                recorded_half=True,
            )
    elif left != 0:
        record(db, user_id, account, -left, "Closing adjustment", TransactionSource.system)
    stop_in_account(db, account)
    account.closed_at = clock.now()
