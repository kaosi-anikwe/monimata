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

"""OPay transaction receipt parser — image OCR (pytesseract).

OPay receipts are screenshots of the in-app transaction detail screen.
The layout is fixed and consistent:

    OPay logo         Transaction Receipt
    ₦AMOUNT
    Successful
    DATE TIME

    Recipient Details   NAME
                        OPay | PHONE (full or masked)

    Sender Details      NAME
                        OPay | PHONE (full or masked)

    Transaction No.     REF_NUMBER

The receipt is one of the two sides', and OPay hides part of each OPay number.
The other side can be at another bank: "MONIE POINT | 5040001234".
"""

from __future__ import annotations

import re
from datetime import datetime, timedelta, timezone

from PIL import Image

from app.services.ingestion.base import ParsedReceipt, Party, ReceiptBankParser
from app.services.ingestion.channels.receipt import ReceiptFile
from app.services.ingestion.registry import BankInfo, register_receipt_parser

_BANK = BankInfo(slug="opay", display_name="OPay")

# ── WAT (West Africa Time = UTC+1) ──────────────────────────────────────────
_WAT = timezone(timedelta(hours=1))

# ── Identification signals ───────────────────────────────────────────────────
# Actual Tesseract output from OPay receipt images:
#   - OPay logo → "<) Pay" (circular logo misread), but "OPay" appears in
#     every phone line as "OPay | PHONE"
#   - Header is literally "Transaction Receipt"
#   - "Successful" always appears on its own line below the amount
#   - "Recipient Details" and "Sender Details" always present
# All three tokens below are always present in the actual OCR output.
_IDENTITY_TOKENS = ("opay", "transaction receipt", "successful")

# ── Regex patterns ───────────────────────────────────────────────────────────

# Amount: Tesseract never outputs the ₦ glyph from images — the number appears
# as bare digits directly above the word "Successful".
# Primary pattern anchored to "Successful" (image path).
# Fallback pattern with currency prefix for pdfplumber text (PDF path).
_AMOUNT_RE = re.compile(r"([\d,]+\.\d{2})\s*\nSuccessful", re.IGNORECASE)
_AMOUNT_PDF_RE = re.compile(r"[₦N#]\s*([\d,]+\.\d{2})")

# Date: "May 13th, 2026 20:03:36"  — ordinal suffix is always present in OPay receipts
_DATE_RE = re.compile(r"([A-Za-z]+\s+\d{1,2}(?:st|nd|rd|th),\s*\d{4}\s+\d{1,2}:\d{2}:\d{2})")

# Transaction reference — "Transaction No. 260513010100240293620823"
# (no colon in actual OCR output; just one or more spaces)
# Tesseract sometimes inserts a space inside the long digit run; allow one
# internal space and strip it afterwards.
_REF_RE = re.compile(r"Transaction\s+No\.\s+([\d]{10,}(?:\s[\d]{5,})?)", re.IGNORECASE)

# "Session ID 100004260513190341164259853627", which a payment to another bank has.
# Both banks know it.
_SESSION_RE = re.compile(r"Session\s+ID\s+(\d[\d ]{18,}\d)", re.IGNORECASE)

# Section header anchors — always "Recipient Details" and "Sender Details"
# These appear on the same line as the counterparty name in OCR output, e.g.:
#   "Recipient Details ADA NGOZI OBI"
_RECIPIENT_SECTION_RE = re.compile(r"Recipient\s+Details", re.IGNORECASE)
_SENDER_SECTION_RE = re.compile(r"Sender\s+Details", re.IGNORECASE)

# A side's bank and number: "OPay | 901 000 1234", "OPay | 901****234" or
# "MONIE POINT | 5040001234". The pipe is a real | in practice; [|lI1] guards
# against rare misreads.
_PARTY_RE = re.compile(r"^[ \t]*(.*?)[ \t]*[|lI1][ \t]*(\d[\d *]+\d)", re.MULTILINE)

# "POS Transfer-MAMA PUT KITCHEN"
_POS_RE = re.compile(r"^POS Transfer\s*-\s*", re.IGNORECASE)

# Stop capturing the sender section at the transaction reference lines
_SECTION_END_RE = re.compile(r"Transaction\s+No\.|Session\s+ID", re.IGNORECASE)


# ── Helpers ──────────────────────────────────────────────────────────────────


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
    cleaned = re.sub(r"(\d+)(st|nd|rd|th)", r"\1", s).replace(",", "").strip()
    for fmt in ("%B %d %Y %H:%M:%S", "%b %d %Y %H:%M:%S"):
        try:
            return datetime.strptime(cleaned, fmt).replace(tzinfo=_WAT)
        except ValueError:
            continue
    return None


def _green_amount(receipt: ReceiptFile) -> str | None:
    """The amount in an image, which OPay prints large in green.

    In greyscale the green is close to the white behind it, so the amount gets
    lost, or its ₦ read as a digit ("450,000.00" for ₦50,000.00). So only what's
    green is kept, in black.
    """
    import numpy as np

    arr = np.array(receipt.image)
    red, green = arr[:, :, 0].astype(int), arr[:, :, 1].astype(int)
    canvas = np.full(arr.shape[:2], 255, dtype=np.uint8)
    canvas[(green - red > 40) & (green > 120)] = 0
    found = re.search(r"[\d,]+\.\d{2}", receipt.ocr(Image.fromarray(canvas)))
    return found.group() if found else None


def _amount(receipt: ReceiptFile) -> int | None:
    if receipt.printed:
        printed = _AMOUNT_PDF_RE.search(receipt.text)
        return _naira_to_kobo(printed.group(1)) if printed else None
    green = _green_amount(receipt)
    if green is not None:
        return _naira_to_kobo(green)
    read = _AMOUNT_RE.search(receipt.text)
    return _naira_to_kobo(read.group(1)) if read else None


def _party(section: str) -> Party:
    """The side a section is about. Its name comes first, then its bank and
    number on one line."""
    line = _PARTY_RE.search(section)
    names = section[: line.start()] if line else section
    name = next((n.strip() for n in names.splitlines() if n.strip()), None)
    return Party(
        name=_POS_RE.sub("", name) if name else None,
        number=re.sub(r"\s+", "", line.group(2)) if line else None,
        bank=(line.group(1).strip() or None) if line else None,
    )


# ── Parser ───────────────────────────────────────────────────────────────────


class _OPayReceiptParser(ReceiptBankParser):
    def read(self, receipt: ReceiptFile) -> ParsedReceipt | None:
        text = receipt.text
        lower = text.lower()
        if not all(token in lower for token in _IDENTITY_TOKENS):
            return None
        recipient = _RECIPIENT_SECTION_RE.search(text)
        sender = _SENDER_SECTION_RE.search(text)
        amount_kobo = _amount(receipt)
        if recipient is None or sender is None or amount_kobo is None:
            return None

        end = _SECTION_END_RE.search(text, sender.end())
        date = _DATE_RE.search(text)
        refs = [m.group(1) for m in (_REF_RE.search(text), _SESSION_RE.search(text)) if m]
        return ParsedReceipt(
            bank_slug=_BANK.slug,
            amount_kobo=amount_kobo,
            sender=_party(text[sender.end() : end.start() if end else sender.end() + 300]),
            recipient=_party(text[recipient.end() : sender.start()]),
            when=_parse_date(date.group(1)) if date else None,
            refs=[re.sub(r"\s+", "", ref) for ref in refs],
        )


register_receipt_parser(_BANK, _OPayReceiptParser())
