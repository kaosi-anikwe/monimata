# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Zenith Bank email alert parser.

Alert format (plain-text body):
    Your account XXXXXXXX has been credited with the sum of NGN 1,234.56
    Your account XXXXXXXX has been debited with the sum of NGN 1,234.56

Sender domain: zenithbank.com
"""

from __future__ import annotations

import re

from app.services.ingestion._utils import to_kobo
from app.services.ingestion.base import EmailBankParser, ParsedTransaction
from app.services.ingestion.registry import BankInfo, register_email_parser

_CREDIT_RE = re.compile(
    r"account\s+(?P<acct>\d+)\s+has been credited with the sum of\s+NGN"
    r"\s*(?P<amount>[\d,]+(?:\.\d{1,2})?)",
    re.IGNORECASE,
)
_DEBIT_RE = re.compile(
    r"account\s+(?P<acct>\d+)\s+has been debited with the sum of\s+NGN"
    r"\s*(?P<amount>[\d,]+(?:\.\d{1,2})?)",
    re.IGNORECASE,
)


class _ZenithEmailParser(EmailBankParser):
    sender_domains: frozenset[str] = frozenset({"zenithbank.com"})

    def parse(self, body: str) -> ParsedTransaction | None:
        for pattern, txn_type in ((_CREDIT_RE, "credit"), (_DEBIT_RE, "debit")):
            m = pattern.search(body)
            if not m:
                continue
            g = m.groupdict()
            amount_kobo = to_kobo(g["amount"])
            if amount_kobo is None:
                continue
            acct = g.get("acct")
            return ParsedTransaction(
                transaction_type=txn_type,
                amount_kobo=amount_kobo,
                account_last4=acct[-4:] if acct else None,
                balance_kobo=None,  # Zenith does not include balance in this template
                narration=None,
                sender_email=None,
            )
        return None


register_email_parser(
    BankInfo(
        slug="zenith",
        display_name="Zenith Bank",
        email_subject_keywords=frozenset(
            {"Transaction Alert", "Credit Alert", "Debit Alert", "e-Alert"}
        ),
    ),
    _ZenithEmailParser(),
)
