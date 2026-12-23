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

"""Transfers: money moving between two accounts in the Plan.

A Transfer is two transactions sharing a ``transfer_id``: one out of an
account, one into another. Neither has a category.

The user says a transaction is half of one. Its other half is a transaction
already in the other account, or one MoniMata records there
(``recorded_half``) until the bank's own alert or statement brings it. A half
from the bank is always kept; a recorded one exists only for its Transfer.
"""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy.orm import Session

from app.core import clock
from app.models.bank_account import BankAccount
from app.models.transaction import STARTING_BALANCE, Transaction, TransactionSource
from app.services.categorization import clean_narration
from app.services.expected import HALF_DAYS_APART, REPEAT_DAYS_APART, near


def _name(account: BankAccount) -> str:
    return account.alias or account.account_name


def filed_by_user(tx: Transaction) -> bool:
    """Whether the user chose its category, here or for others like it."""
    return tx.is_split or (
        tx.category_id is not None and tx.categorization_source in (None, "manual", "exact_match")
    )


def _clear_category(tx: Transaction) -> None:
    tx.category_id = None
    tx.categorization_source = None
    tx.category_confidence = 0
    tx.splits.clear()
    tx.is_split = False


def other_half(db: Session, tx: Transaction) -> Transaction | None:
    if tx.transfer_id is None:
        return None
    return (
        db.query(Transaction)
        .filter(Transaction.transfer_id == tx.transfer_id, Transaction.id != tx.id)
        .first()
    )


def matches(
    db: Session,
    plan_id: str,
    *,
    amount: int,
    when: datetime,
    account_id: str | None = None,
    not_account_id: str | None = None,
    days: int = HALF_DAYS_APART,
) -> list[Transaction]:
    """Transactions that could be a Transfer's half of ``amount`` (signed) at
    ``when``: within ``days`` and not in a Transfer yet, nearest first."""
    start, end = near(when, days)
    query = db.query(Transaction).filter(
        Transaction.plan_id == plan_id,
        Transaction.amount == amount,
        Transaction.transfer_id.is_(None),
        Transaction.source != TransactionSource.system,
        Transaction.narration != STARTING_BALANCE,
        Transaction.date >= start,
        Transaction.date < end,
    )
    if account_id is not None:
        query = query.filter(Transaction.account_id == account_id)
    if not_account_id is not None:
        query = query.filter(Transaction.account_id != not_account_id)
    return sorted(query.all(), key=lambda t: abs(t.date - when))


def cash_account(db: Session, plan_id: str, currency: str, since: datetime) -> BankAccount:
    """The Plan's open cash account, or a new empty one that starts on the day
    of ``since``."""
    account = (
        db.query(BankAccount)
        .filter(
            BankAccount.plan_id == plan_id,
            BankAccount.account_type == "CASH",
            BankAccount.closed_at.is_(None),
        )
        .order_by(BankAccount.created_at)
        .first()
    )
    if account is None:
        account = BankAccount(
            plan_id=plan_id,
            institution="Cash",
            account_name="Cash",
            alias="Cash",
            account_type="CASH",
            currency=currency,
            balance=0,
            starts_at=clock.day_start(clock.local_date(since)),
        )
        db.add(account)
        db.flush()
    return account


def _record_half(
    db: Session,
    account: BankAccount,
    other: BankAccount,
    *,
    amount: int,
    when: datetime,
    user_id: str | None,
    transfer_id: str,
    memo: str | None = None,
    repeat_id: str | None = None,
    from_repeat: bool = False,
) -> Transaction:
    words = f"Transfer from {_name(other)}" if amount > 0 else f"Transfer to {_name(other)}"
    tx = Transaction(
        plan_id=account.plan_id,
        created_by=user_id,
        account_id=account.id,
        date=when,
        amount=amount,
        narration=words,
        cleaned_narration=clean_narration(words),
        type="credit" if amount > 0 else "debit",
        memo=memo,
        source=TransactionSource.manual,
        transfer_id=transfer_id,
        recorded_half=True,
        recurrence_id=repeat_id,
        from_repeat=from_repeat,
    )
    db.add(tx)
    return tx


def mark(
    db: Session, tx: Transaction, account: BankAccount, match: Transaction | None, user_id: str
) -> None:
    """Make ``tx`` half of a Transfer with ``account``: with ``match``, or with
    a half recorded there. Flushes."""
    transfer_id = str(uuid.uuid4())
    _clear_category(tx)
    tx.transfer_id = transfer_id
    # A repeat goes on as the whole Transfer.
    if match is not None:
        tx.recurrence_id = match.recurrence_id = tx.recurrence_id or match.recurrence_id
    if match is not None:
        _clear_category(match)
        match.transfer_id = transfer_id
    else:
        _record_half(
            db,
            account,
            tx.account,
            amount=-tx.amount,
            when=tx.date,
            user_id=user_id,
            transfer_id=transfer_id,
            repeat_id=tx.recurrence_id,
        )
    db.flush()


def add(
    db: Session,
    source: BankAccount,
    target: BankAccount,
    *,
    amount: int,
    when: datetime,
    memo: str | None,
    user_id: str | None,
    transfer_id: str | None = None,
    repeat_id: str | None = None,
) -> Transaction:
    """Record a Transfer the user entered, or the next of one that repeats
    (``repeat_id``). Returns the half that left.

    The bank may have reported either half already. One it did, that the user
    hasn't categorised themselves, is used instead of recording it again.
    """
    transfer_id = transfer_id or str(uuid.uuid4())
    days = REPEAT_DAYS_APART if repeat_id else HALF_DAYS_APART
    halves: list[Transaction] = []
    for account, other, signed in ((source, target, -amount), (target, source, amount)):
        reported = next(
            (
                t
                for t in matches(
                    db, account.plan_id, amount=signed, when=when, account_id=account.id, days=days
                )
                if t.source != TransactionSource.manual
                and not filed_by_user(t)
                and (repeat_id is None or t.recurrence_id is None)
            ),
            None,
        )
        if reported is not None:
            _clear_category(reported)
            reported.transfer_id = transfer_id
            reported.memo = memo or reported.memo
            reported.recurrence_id = repeat_id or reported.recurrence_id
            halves.append(reported)
        else:
            halves.append(
                _record_half(
                    db,
                    account,
                    other,
                    amount=signed,
                    when=when,
                    user_id=user_id,
                    transfer_id=transfer_id,
                    memo=memo,
                    repeat_id=repeat_id,
                    from_repeat=repeat_id is not None,
                )
            )
    db.flush()
    return halves[0]


def unmark(db: Session, tx: Transaction) -> Transaction:
    """Undo a Transfer. A half from the bank stays, as an ordinary transaction;
    a recorded one goes. When both were recorded, ``tx`` stays. Returns a
    transaction that's left. Flushes."""
    other = other_half(db, tx)
    keep, drop = (
        (other, tx) if other and tx.recorded_half and not other.recorded_half else (tx, other)
    )
    if drop is not None and drop.recorded_half:
        db.delete(drop)
    elif drop is not None:
        drop.transfer_id = None
        drop.recurrence_id = None
    keep.transfer_id = None
    keep.recorded_half = False
    db.flush()
    return keep


def let_go(db: Session, tx: Transaction) -> None:
    """Free the other half of a transaction about to be deleted: one MoniMata
    recorded goes with it, one from the bank stays."""
    other = other_half(db, tx)
    if other is None:
        return
    if other.recorded_half:
        db.delete(other)
    else:
        other.transfer_id = None
        other.recurrence_id = None
