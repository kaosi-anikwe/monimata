# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Access Bank receipt parser: a PDF from the AccessMore app, or a picture of it.

A table of labels and values::

    Transaction Receipt
    Generated from AccessMore on 14/05/26 09:00:00
    Transaction Amount      N7,500
    Transaction Type        INTER-BANK
    Transaction Date        2026-05-13 20:03:36
    Sender                  ADA NGOZI OBI
                            KEMI ADE
    Beneficiary             0120001234
                            Sterling Bank
    Remark
    Transaction Reference   NXG000014260513200336000000000000
    Session Id              000014260513200336000000000000
    Transaction Status      Transfer Request Successful

It's the sender's, who banks with Access. It has their name but no account
number.
"""

from __future__ import annotations

import re
from datetime import datetime

from app.services.ingestion._utils import WAT, to_kobo
from app.services.ingestion.base import ParsedReceipt, Party, ReceiptBankParser
from app.services.ingestion.channels.receipt import ReceiptFile
from app.services.ingestion.registry import BankInfo, register_receipt_parser

_BANK = BankInfo(slug="access", display_name="Access Bank")

_IDENTITY_TOKENS = ("transaction receipt", "accessmore")

_AMOUNT_RE = re.compile(r"^Transaction Amount\s+\D{0,3}?([\d,]+(?:\.\d{1,2})?)\s*$", re.M | re.I)
_DATE_RE = re.compile(r"^Transaction Date\s+(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})", re.M | re.I)
_STATUS_RE = re.compile(r"^Transaction Status\b.*\bSuccessful\b", re.M | re.I)
# The beneficiary's name, number and bank are each on a line, with the label
# beside the number.
_SIDES_RE = re.compile(
    r"^Sender\s+(?P<sender>[^\n]+)\n(?P<name>.*?)^(?:Beneficiary\s+)?(?P<number>\d{10})\s*$"
    r"(?P<bank>.*?)^Remark\b(?P<remark>.*?)^Transaction Reference\b",
    re.M | re.S | re.I,
)
# A picture can be read with a space inside.
_REF_RE = re.compile(r"^Transaction Reference\s+([A-Z0-9][A-Z0-9 ]{9,})$", re.M | re.I)
_SESSION_RE = re.compile(r"^Session Id\s+(\d[\d ]{18,}\d)\s*$", re.M | re.I)


def _words(text: str) -> str | None:
    return re.sub(r"\s+", " ", text).strip() or None


def _when(text: str) -> datetime | None:
    try:
        return datetime.strptime(text, "%Y-%m-%d %H:%M:%S").replace(tzinfo=WAT)
    except ValueError:
        return None


class _AccessBankReceiptParser(ReceiptBankParser):
    def read(self, receipt: ReceiptFile) -> ParsedReceipt | None:
        text = receipt.text
        lower = text.lower()
        if not all(token in lower for token in _IDENTITY_TOKENS):
            return None
        amount, sides = _AMOUNT_RE.search(text), _SIDES_RE.search(text)
        amount_kobo = to_kobo(amount.group(1)) if amount else None
        if amount_kobo is None or sides is None or not _STATUS_RE.search(text):
            return None

        date = _DATE_RE.search(text)
        refs = [m.group(1) for m in (_REF_RE.search(text), _SESSION_RE.search(text)) if m]
        return ParsedReceipt(
            bank_slug=_BANK.slug,
            amount_kobo=amount_kobo,
            sender=Party(
                name=_words(sides.group("sender")), bank=_BANK.display_name, unnumbered=True
            ),
            recipient=Party(
                name=_words(sides.group("name")),
                number=sides.group("number"),
                bank=_words(sides.group("bank")),
            ),
            when=_when(date.group(1)) if date else None,
            refs=[re.sub(r"\s+", "", ref) for ref in refs],
            narration=_words(sides.group("remark")),
        )


register_receipt_parser(_BANK, _AccessBankReceiptParser())
