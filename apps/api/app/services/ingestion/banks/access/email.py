# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Access Bank email alert parser.

The alerts are HTML only, a table of labels and values. As text::

    Your account has been Debited
    NGN 1,234.56
    Transaction Summary
    A/C Number
    123******234
    Description
    MOBILE TRF TO GTB/for rent/ADA OBI
    Reference Number
    000ABCD000000001
    Transaction Date
    28-Dec-2026
    Available Balance
    5,000.00

They give the day but not the time.

Sender domain: accessbankplc.com
"""

from __future__ import annotations

import re
from datetime import datetime

from app.services.ingestion._utils import WAT, to_kobo
from app.services.ingestion.base import EmailBankParser, ParsedTransaction
from app.services.ingestion.registry import BankInfo, register_email_parser

# Forwarded by hand, bold text can have asterisks around it.
_MOVED_RE = re.compile(
    r"Your account has been\s+\*?(?P<kind>Debited|Credited)[\s*]+"
    r"(?P<currency>[A-Z]{3})\s*(?P<amount>[\d,]+(?:\.\d{1,2})?)",
    re.IGNORECASE,
)
_LABELS = (
    "A/C Number",
    "Account Name",
    "Description",
    "Reference Number",
    "Transaction Branch",
    "Transaction Date",
    "Value Date",
    "Available Balance",
)
_LAST_DIGITS_RE = re.compile(r"\d{3,}$")
_BALANCE_RE = re.compile(r"-?[\d,]+\.\d{2}")


def _field(label: str, body: str) -> str | None:
    """The value after a label, on its line or the next one with text."""
    found = re.search(
        rf"^[ \t*]*{re.escape(label)}[\s*:]+(\S.*?)[ \t*]*$", body, re.IGNORECASE | re.MULTILINE
    )
    # A label with no value is followed by the next label.
    return found.group(1) if found and found.group(1) not in _LABELS else None


def _day(text: str | None) -> datetime | None:
    try:
        return datetime.strptime(text or "", "%d-%b-%Y").replace(tzinfo=WAT)
    except ValueError:
        return None


class _AccessBankEmailParser(EmailBankParser):
    sender_domains: frozenset[str] = frozenset({"accessbankplc.com"})

    def parse(self, body: str) -> ParsedTransaction | None:
        moved = _MOVED_RE.search(body)
        number = _LAST_DIGITS_RE.search(_field("A/C Number", body) or "")
        amount_kobo = to_kobo(moved.group("amount")) if moved else None
        if moved is None or number is None or amount_kobo is None:
            return None
        balance = _BALANCE_RE.search(_field("Available Balance", body) or "")
        return ParsedTransaction(
            transaction_type="debit" if moved.group("kind").lower() == "debited" else "credit",
            amount_kobo=amount_kobo,
            account_last4=number.group()[-4:],
            balance_kobo=to_kobo(balance.group()) if balance else None,
            narration=_field("Description", body),
            sender_email=None,
            transaction_ref=_field("Reference Number", body),
            transaction_date=_day(_field("Transaction Date", body)),
            currency=moved.group("currency").upper(),
            day_only=True,
        )


register_email_parser(
    BankInfo(
        slug="access",
        display_name="Access Bank",
        email_subject_keywords=frozenset({"Transaction Alert", "Account Statement"}),
    ),
    _AccessBankEmailParser(),
)
