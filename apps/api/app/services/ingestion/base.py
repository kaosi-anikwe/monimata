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

"""
Core types for the bank data ingestion system.

``ParsedTransaction`` is the channel-agnostic output produced by every
parser, regardless of whether the source was an email alert, an uploaded
statement, a forwarded receipt, or any future channel.

``EmailBankParser``     — Protocol for email alert parsers.
``StatementBankParser`` — Protocol for bank statement parsers (PDF/CSV upload
                          or forwarded statement).  Returns a list because a
                          statement contains multiple transactions.
``ReceiptBankParser``   — Protocol for receipt parsers (image or PDF).  Returns
                          who paid whom; ``app.services.receipts`` works out
                          which of the user's accounts that is.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime
from typing import TYPE_CHECKING, Protocol

from app.core.money import from_kobo

if TYPE_CHECKING:
    from app.services.ingestion.channels.receipt import ReceiptFile


@dataclass
class ParsedTransaction:
    """Channel-agnostic transaction extracted from any ingestion source."""

    transaction_type: str  # "credit" | "debit"
    amount_kobo: int
    account_last4: str | None
    balance_kobo: int | None
    narration: str | None
    sender_email: str | None  # for email channel: the From address; filled in by dispatcher
    # Bank-issued reference — used for idempotent upsert / dedup.
    transaction_ref: str | None = field(default=None)
    # Timestamp extracted from the alert body (already converted to UTC).
    # Falls back to datetime.now(UTC) at insert time if absent.
    transaction_date: datetime | None = field(default=None)
    # The currency the alert states. Parsers read naira today; an alert in a
    # currency its account isn't in is held.
    currency: str = field(default="NGN")

    # Parsers read Nigerian banks' naira amounts, so they fill in kobo; the
    # rest of the API counts milliunits (app/core/money.py) and reads these.
    @property
    def amount(self) -> int:
        return from_kobo(self.amount_kobo)

    @property
    def balance(self) -> int | None:
        return from_kobo(self.balance_kobo) if self.balance_kobo is not None else None


@dataclass
class ParsedStatement:
    """What a statement says: its transactions, oldest first, and how it closes."""

    transactions: list[ParsedTransaction]
    closing_balance_kobo: int | None = None
    # The moment the closing balance was true.
    closing_at: datetime | None = None
    # The bank prints a transaction's day but not its time.
    day_only: bool = False
    # The bank prints no reference, so the parser made each row's from the row.
    # It can't match a reference on an alert.
    made_refs: bool = False

    @property
    def closing_balance(self) -> int | None:
        kobo = self.closing_balance_kobo
        return from_kobo(kobo) if kobo is not None else None


class EmailBankParser(Protocol):
    """
    Protocol that every bank-specific email parser must satisfy.

    ``sender_domains`` — set of email domains that identify this bank's
        alert emails.  Routing is done exclusively by sender domain.

    ``parse(body)`` — receives the plain-text email body; returns a
        ``ParsedTransaction`` on success, or ``None`` if the template is
        unrecognised (log a warning so the new template can be added).
    """

    sender_domains: frozenset[str]

    def parse(self, body: str) -> ParsedTransaction | None: ...


class StatementBankParser(Protocol):
    """
    Protocol that every bank-specific statement parser must satisfy.

    ``identify(content, email_body)`` — given raw file bytes and the
        optional forwarding email body, returns ``(account_number, bank_slug)``
        if the file is recognised as belonging to this bank, or ``None``
        otherwise.  Used to auto-detect the bank when a statement is
        forwarded by email.  ``email_body`` may be an empty string if the
        attachment was uploaded directly.

    ``parse(content, filename)`` — receives the raw file bytes and the
        original filename (used to distinguish PDF from CSV).  Returns a
        ``ParsedStatement``, with no transactions if the file is
        structurally valid but contains none.  Raises
        ``ValueError`` if the file format is unrecognised or corrupt.
    """

    def identify(
        self, content: bytes, email_body: str, password: str = ""
    ) -> tuple[str, str] | None: ...
    def parse(self, content: bytes, filename: str, password: str = "") -> ParsedStatement: ...


@dataclass
class Party:
    """One side of a receipt, as the bank printed it."""

    name: str | None = None
    # Its digits, with ``*`` in place of those the bank hides.
    number: str | None = None
    bank: str | None = None


@dataclass
class ParsedReceipt:
    """What a receipt says. The bank that made it is the one whose app it's
    from, which needn't be the user's: people are sent their payer's receipt."""

    bank_slug: str
    amount_kobo: int
    sender: Party
    recipient: Party
    when: datetime | None = None
    # The bank's own reference first, then any that both banks share.
    refs: list[str] = field(default_factory=list)
    # The payer's words, when the receipt prints them.
    narration: str | None = None

    @property
    def amount(self) -> int:
        return from_kobo(self.amount_kobo)


class ReceiptBankParser(Protocol):
    """
    Protocol that every bank-specific receipt parser must satisfy.

    ``read(receipt)`` — returns what the receipt says, or ``None`` when it
        isn't this bank's or can't be read.  ``receipt.text`` has its text,
        read once for every parser. When it came from a picture,
        ``receipt.printed`` is empty, and ``receipt.image`` and
        ``receipt.ocr()`` are there for a detail that needs its own look.
    """

    def read(self, receipt: ReceiptFile) -> ParsedReceipt | None: ...
