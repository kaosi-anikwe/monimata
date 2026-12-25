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

"""First Bank of Nigeria transaction receipt parser — image / PDF OCR.

FirstBank receipts are generated from the mobile app or internet banking
portal and share a consistent labeled key-value layout:

    Transaction Receipt
    Successful
    ₦ AMOUNT
    AMOUNT IN WORDS
    DATE TIME

    From:               *****NNNNN        (masked sender account)
    Sender Name:        SENDER FULL NAME
    Beneficiary Name:   BENEFICIARY FULL NAME
    Account No:         NNNNNNNNNN        (beneficiary full account number)
    Bank:               BANK NAME
    Transaction Type:   Interbank Transfer
    Reference No:       NNNN…NNNN         (long numeric reference)
    Narration:          …

The receipt is the sender's, who banks with First Bank. The beneficiary can be
at any bank, and is often the one who was sent the receipt.
"""

from __future__ import annotations

import re
from datetime import UTC, datetime, timedelta, timezone

import pytesseract

from app.services.ingestion.base import ParsedReceipt, Party, ReceiptBankParser
from app.services.ingestion.channels.receipt import ReceiptFile
from app.services.ingestion.registry import BankInfo, register_receipt_parser

_BANK = BankInfo(slug="firstbank", display_name="First Bank")

# ── WAT (West Africa Time = UTC+1) ───────────────────────────────────────────
_WAT = timezone(timedelta(hours=1))

# ── Identity ─────────────────────────────────────────────────────────────────
# "firstbank" appears in the logo text; "transaction receipt" and "successful"
# are always the first two content lines on every FirstBank receipt.
_IDENTITY_TOKENS = ("transaction receipt", "successful", "firstbank")

# ── Regexes ───────────────────────────────────────────────────────────────────

# Amount — ₦ may be rendered by Tesseract as "N", "#", "₦", or missing
# entirely.  The amount always precedes "Two Hundred…" / "Only" word line
# or appears alone on a line near the top.
_AMOUNT_RE = re.compile(r"[₦N#]\s*([\d,]+\.\d{2})", re.IGNORECASE)
_AMOUNT_BARE_RE = re.compile(r"^([\d,]+\.\d{2})\s*$", re.MULTILINE)

# Date — "May 28, 2026 18:36:07" (no ordinal suffix, 24-hour clock)
_DATE_RE = re.compile(r"([A-Za-z]+\s+\d{1,2},\s*\d{4}\s+\d{1,2}:\d{2}:\d{2})")

# "From: *****01234": the sender's account. Exact in a PDF; in an image the
# asterisks come out as letters and digits.
_FROM_RE = re.compile(r"^[ \t]*From[:\s]+\*+\s*(\d+)", re.IGNORECASE | re.MULTILINE)
# How many of its last digits an image gives for certain: those before them can
# be misread asterisks.
_FROM_DIGITS = 3

# "Account No: 1230001234" — beneficiary's full account number
_ACCOUNT_NO_RE = re.compile(r"^[ \t]*Account\s*No[:\s]+(\d{10,})", re.IGNORECASE | re.MULTILINE)

# "Reference No: 00001626052818360700208533056", or one that starts with letters.
_REF_RE = re.compile(
    r"^[ \t]*Reference\s*No[:\s]+([A-Z0-9]{10,}(?:[ \t]\d{4,})?)", re.IGNORECASE | re.MULTILINE
)

# Named field helper — handles "Label: Value" on a single line
_FIELD_RE_CACHE: dict[str, re.Pattern[str]] = {}


def _get_field(label: str, text: str) -> str | None:
    """Return the value for *label* from a ``Label: Value`` line, or ``None``."""
    if label not in _FIELD_RE_CACHE:
        _FIELD_RE_CACHE[label] = re.compile(
            rf"^[ \t]*{re.escape(label)}[:\s]+(.+?)[ \t]*$",
            re.IGNORECASE | re.MULTILINE,
        )
    m = _FIELD_RE_CACHE[label].search(text)
    return m.group(1).strip() or None if m else None


# ── Helpers ───────────────────────────────────────────────────────────────────


def _naira_to_kobo(s: str) -> int | None:
    s = s.strip().replace(",", "")
    try:
        if "." in s:
            integer, decimal = s.split(".", 1)
            decimal = decimal.ljust(2, "0")[:2]
            return int(integer) * 100 + int(decimal)
        return int(s) * 100
    except (ValueError, AttributeError):
        return None


def _parse_date(s: str) -> datetime | None:
    """Parse "May 28, 2026 18:36:07" → UTC-aware datetime."""
    cleaned = s.strip()
    for fmt in ("%B %d, %Y %H:%M:%S", "%b %d, %Y %H:%M:%S"):
        try:
            return datetime.strptime(cleaned, fmt).replace(tzinfo=_WAT).astimezone(UTC)
        except ValueError:
            continue
    return None


def _sender_number(receipt: ReceiptFile) -> str | None:
    """The sender's account number with its hidden digits as ``*``."""
    printed = _FROM_RE.search(receipt.text)
    if printed:
        return f"*{printed.group(1)}"
    if receipt.printed:
        return None
    # The line on its own: among the others its digits get lost.
    picture = receipt.image
    words = pytesseract.image_to_data(
        picture.convert("L").resize((picture.width * 2, picture.height * 2)),
        config="--oem 3 --psm 6",
        output_type=pytesseract.Output.DICT,
        timeout=10,
    )
    for i, word in enumerate(words["text"]):
        if word.strip().lower() in ("from:", "from"):
            left, top, width, height = (
                words[side][i] // 2 for side in ("left", "top", "width", "height")
            )
            line = picture.crop((left + width, top - height, picture.width, top + 2 * height))
            digits = re.sub(r"\D", "", receipt.ocr(line, scale=3, psm=7))
            return f"*{digits[-_FROM_DIGITS:]}" if len(digits) >= _FROM_DIGITS else None
    return None


# ── Parser ────────────────────────────────────────────────────────────────────


class _FirstBankReceiptParser(ReceiptBankParser):
    def read(self, receipt: ReceiptFile) -> ParsedReceipt | None:
        text = receipt.text
        lower = text.lower()
        if not all(token in lower for token in _IDENTITY_TOKENS):
            return None

        amount = _AMOUNT_RE.search(text) or _AMOUNT_BARE_RE.search(text)
        amount_kobo = _naira_to_kobo(amount.group(1)) if amount else None
        if amount_kobo is None:
            return None

        date = _DATE_RE.search(text)
        ref = _REF_RE.search(text)
        account = _ACCOUNT_NO_RE.search(text)
        narration = _get_field("Narration", text)
        return ParsedReceipt(
            bank_slug=_BANK.slug,
            amount_kobo=amount_kobo,
            sender=Party(
                name=_get_field("Sender Name", text),
                number=_sender_number(receipt),
                bank=_BANK.display_name,
            ),
            recipient=Party(
                name=_get_field("Beneficiary Name", text),
                number=account.group(1) if account else None,
                bank=_get_field("Bank", text),
            ),
            when=_parse_date(date.group(1)) if date else None,
            refs=[re.sub(r"\s+", "", ref.group(1))] if ref else [],
            # It prints "None" when the sender wrote nothing.
            narration=narration if narration and narration.lower() != "none" else None,
        )


register_receipt_parser(_BANK, _FirstBankReceiptParser())
