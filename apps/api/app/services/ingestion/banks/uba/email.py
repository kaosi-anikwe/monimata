# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""UBA email alert parser.

Alert format (plain-text body):
    Acct:XXXXXXXXXX. Credit Alert of NGN1,234.56
    Acct:XXXXXXXXXX. Debit Alert of NGN1,234.56

Sender domain: ubagroup.com
"""

from __future__ import annotations

import re

from app.services.ingestion._utils import to_kobo
from app.services.ingestion.base import EmailBankParser, ParsedTransaction
from app.services.ingestion.registry import BankInfo, register_email_parser

_CREDIT_RE = re.compile(
    r"Acct:(?P<acct>\d+)\.\s*Credit Alert of NGN\s*(?P<amount>[\d,]+(?:\.\d{1,2})?)",
    re.IGNORECASE,
)
_DEBIT_RE = re.compile(
    r"Acct:(?P<acct>\d+)\.\s*Debit Alert of NGN\s*(?P<amount>[\d,]+(?:\.\d{1,2})?)",
    re.IGNORECASE,
)


class _UBAEmailParser(EmailBankParser):
    sender_domains: frozenset[str] = frozenset({"ubagroup.com"})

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
                balance_kobo=None,  # UBA alerts do not include balance in this template
                narration=None,
                sender_email=None,
            )
        return None


register_email_parser(
    BankInfo(
        slug="uba",
        display_name="UBA",
        email_subject_keywords=frozenset({"Transaction Alert", "Credit Alert", "Debit Alert"}),
    ),
    _UBAEmailParser(),
)
