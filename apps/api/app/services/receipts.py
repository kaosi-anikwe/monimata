# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Receipts: which of the user's accounts one belongs to, whether its transaction
is already there, and adding it.

A receipt names both sides, and its bank is the payer's as often as the user's:
people are sent the receipt of what they were paid. So each side is looked for
among all the accounts, whatever their bank. The file itself is never
kept.
"""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Literal

from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core import clock
from app.models.bank_account import BankAccount
from app.models.transaction import STARTING_BALANCE, Transaction, TransactionSource
from app.services import expected, transfers
from app.services.categorization import clean_narration
from app.services.held_alerts import account_number
from app.services.ingestion import ParsedReceipt, Party
from app.services.ingestion.describe import name_case
from app.services.ingestion.registry import bank_named, get_bank

# An alert and a receipt of the same payment have nearly the same time.
_AT_ONCE = timedelta(minutes=15)


class ReceiptError(Exception):
    """Why a receipt can't be used, in words for the user. ``closed`` is the name
    of its account, when that's why. ``several`` is its bank's, when the user has
    more than one account there and nothing says which paid. Otherwise it isn't
    in any of the Plans."""

    def __init__(self, closed: str | None = None, several: str | None = None) -> None:
        if closed:
            why = f"{closed} is closed. Reopen it to add this receipt."
        elif several:
            why = (
                f"This receipt doesn't say which of your {several} accounts paid. "
                "Fill it in by hand."
            )
        else:
            why = "This receipt isn't for an account in your plan. Add that account first."
        super().__init__(why)
        self.closed = closed
        self.several = several


@dataclass
class Read:
    """A receipt's payment, as it happened to one of the Plan's accounts."""

    account: BankAccount
    # Signed: negative for money out.
    amount: int
    narration: str
    receipt: ParsedReceipt
    # The other side, when that's the user's too.
    to_account: BankAccount | None = None

    @property
    def type(self) -> Literal["debit", "credit"]:
        return "debit" if self.amount < 0 else "credit"

    @property
    def reference(self) -> str | None:
        """The one this account's bank is likeliest to report it with: its own
        when it made the receipt, or else the one both banks share."""
        refs = self.receipt.refs
        if not refs:
            return None
        return refs[0] if self.account.bank_slug == self.receipt.bank_slug else refs[-1]


# ── Whose it is ──────────────────────────────────────────────────────────────


def _is_side(account: BankAccount, side: Party) -> bool:
    number = account_number(account)
    if not number or not side.number:
        return False
    named = bank_named(side.bank)
    if "*" in side.number:
        # A few digits only say which account at that bank.
        start, end = side.number.split("*", 1)[0], side.number.rsplit("*", 1)[1]
        return (
            named is not None
            and named.slug == account.bank_slug
            and len(end) >= 3
            and number.startswith(start)
            and number.endswith(end)
        )
    # Phone numbers are account numbers at several banks.
    return side.number[-10:] == number and (named is None or named.slug == account.bank_slug)


def _same_person(one: str | None, other: str | None) -> bool:
    """Whether two banks' names are one person's: they put them in another
    order, and can leave a middle name out."""
    ours, theirs = (set((name or "").upper().replace(",", " ").split()) for name in (one, other))
    return len(ours & theirs) >= 2 and (ours <= theirs or theirs <= ours)


def _unnumbered_sender(
    accounts: list[BankAccount],
    receipt: ParsedReceipt,
    recipient: BankAccount | None,
    user_id: str,
    account_id: str | None,
) -> BankAccount | None:
    """The sender's account, on a receipt that only says their bank and name.

    Someone paying the user sends a receipt like that too. So when the user was
    paid, it's theirs only if both names are the same. When they weren't, the
    receipt is of what they paid. Raises ``ReceiptError`` when it could be any
    of several accounts.
    """
    if recipient is not None and not _same_person(receipt.sender.name, receipt.recipient.name):
        return None
    bank = bank_named(receipt.sender.bank)
    there = [a for a in accounts if bank is not None and a.bank_slug == bank.slug]
    could_be = [a for a in there if a.closed_at is None] or there[:1]
    # Two people in a plan can each have one: it's the one of who has the receipt.
    if len(own := [a for a in could_be if a.added_by == user_id]) == 1:
        could_be = own
    could_be = [a for a in could_be if a.id == account_id] or could_be
    if len(could_be) > 1:
        raise ReceiptError(several=bank.display_name if bank else None)
    return could_be[0] if could_be else None


def place(
    db: Session,
    plan_ids: Iterable[str],
    receipt: ParsedReceipt,
    *,
    user_id: str,
    account_id: str | None = None,
) -> Read:
    """Find the receipt's account in the Plans of *user_id*, who has the
    receipt. Raises ``ReceiptError``.

    When both sides are the user's it's the sender, or *account_id* if that's
    the other one.
    """
    accounts = (
        db.query(BankAccount)
        .filter(BankAccount.plan_id.in_(plan_ids), BankAccount.account_number.isnot(None))
        .order_by(BankAccount.closed_at.isnot(None), BankAccount.created_at)
        .all()
    )
    recipient = next((a for a in accounts if _is_side(a, receipt.recipient)), None)
    if receipt.sender.unnumbered:
        sender = _unnumbered_sender(accounts, receipt, recipient, user_id, account_id)
    else:
        sender = next((a for a in accounts if _is_side(a, receipt.sender)), None)
    still_open = [a for a in (sender, recipient) if a is not None and a.closed_at is None]
    if not still_open:
        closed = sender or recipient
        raise ReceiptError(closed.alias or closed.account_name if closed else None)
    if account_id is not None:
        still_open.sort(key=lambda a: a.id != account_id)
    account = still_open[0]
    paid = account is sender
    other = receipt.recipient if paid else receipt.sender
    bank = get_bank(receipt.bank_slug)
    who = other.name or other.bank or (bank.display_name if bank else "your bank")
    narration = name_case(who)
    if receipt.narration:
        narration += f" · {receipt.narration}"
    return Read(
        account=account,
        amount=-receipt.amount if paid else receipt.amount,
        narration=narration,
        receipt=receipt,
        to_account=next((a for a in still_open[1:] if a.plan_id == account.plan_id), None),
    )


# ── What's already there ─────────────────────────────────────────────────────


def _rules_out(ours: str | None, refs: list[str]) -> bool:
    """Whether a transaction's reference shows it's another payment."""
    return ours is not None and ours not in refs and not expected.other_kind(ours, refs)


def already_here(db: Session, read: Read) -> Transaction | None:
    """The transaction this receipt is of, when the account has it for certain."""
    refs, when = read.receipt.refs, read.receipt.when
    here = db.query(Transaction).filter(Transaction.account_id == read.account.id)
    if refs:
        known = here.filter(
            or_(Transaction.external_ref.in_(refs), Transaction.statement_ref.in_(refs))
        ).first()
        if known is not None:
            return known
    if when is None:
        return None
    waiting = expected.expected_for(
        db, read.account, amount=read.amount, when=when, narration=read.narration
    )
    if waiting is not None:
        return waiting

    start, end = expected.near(when, expected.HALF_DAYS_APART)
    alike = [
        t
        for t in here.filter(
            Transaction.amount == read.amount,
            Transaction.date >= start,
            Transaction.date < end,
            Transaction.source != TransactionSource.system,
            Transaction.narration != STARTING_BALANCE,
        )
        if not _rules_out(t.external_ref, refs) and not _rules_out(t.statement_ref, refs)
    ]
    timed = (TransactionSource.bank_alert, TransactionSource.receipt)
    at_once = [t for t in alike if t.source in timed and abs(t.date - when) <= _AT_ONCE]
    if at_once:
        return at_once[0] if len(at_once) == 1 else None
    # The rest have a day but maybe not the time, so their words must fit too.
    fitting = [
        t for t in alike if t.source not in timed and not expected.other_merchant(t, read.narration)
    ]
    same_day = [t for t in fitting if clock.local_date(t.date) == clock.local_date(when)]
    nearest = same_day or fitting
    return nearest[0] if len(nearest) == 1 else None


def settle(tx: Transaction, read: Read) -> None:
    """Have a transaction that was already there take what the receipt knows.
    What the bank has reported stays as it is."""
    stands_in = tx.recorded_half or tx.from_repeat or tx.source == TransactionSource.manual
    if stands_in and tx.statement_ref is None:
        expected.give_way(tx, TransactionSource.receipt, read.narration)
        tx.date = read.receipt.when or tx.date
    tx.external_ref = tx.external_ref or read.reference


# ── Adding it ────────────────────────────────────────────────────────────────


def add(db: Session, read: Read, user_id: str) -> Transaction:
    """Record the receipt's payment, for one nobody fills a form in for. A
    Transfer when both sides are the user's; returns the half that left."""
    when = read.receipt.when or datetime.now(UTC)
    if read.to_account is not None:
        half = transfers.add(
            db,
            read.account,
            read.to_account,
            amount=abs(read.amount),
            when=when,
            memo=None,
            user_id=user_id,
        )
        half.external_ref = half.external_ref or read.reference
        return half
    tx = Transaction(
        plan_id=read.account.plan_id,
        created_by=user_id,
        account_id=read.account.id,
        date=when,
        amount=read.amount,
        type=read.type,
        narration=read.narration,
        cleaned_narration=clean_narration(read.narration),
        source=TransactionSource.receipt,
        external_ref=read.reference,
    )
    db.add(tx)
    db.flush()
    maybe = expected.reported_already(db, tx)
    if maybe is not None:
        tx.possible_duplicate_of = str(maybe.id)
    return tx
