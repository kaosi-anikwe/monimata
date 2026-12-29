# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Access Bank statement parser (PDF).

The monthly statement is locked with the full number of the customer's first
account. Its first page sums up each account, and each then has its own part::

    Account Number:    123****234
    ...
    Post Date | Value Date | Narration | Ref/Cheque No. | Debits | Credits | Balance

Only part of a number is printed, so the password says whose the statement is.
When it covers several accounts, only the one the password belongs to is read.

What was read is checked against the totals on the first page. If they differ
the layout has changed, and nothing is imported.

The printed Opening Balance can be wrong: it has been seen to leave out the
month's first transactions, and then every row's balance is off by as much. The
Closing Balance was right, so it's the one used, and the rows' balances only
when they lead to it.
"""

from __future__ import annotations

import hashlib
import re
from collections import Counter
from dataclasses import dataclass, field
from datetime import datetime, timedelta

from app.services.ingestion._utils import WAT, to_kobo
from app.services.ingestion.base import ParsedStatement, ParsedTransaction, StatementBankParser
from app.services.ingestion.channels.statement import register_statement_password_fn
from app.services.ingestion.pdf import Run, read_pages
from app.services.ingestion.registry import BankInfo, register_statement_parser

_BANK = BankInfo(slug="access", display_name="Access Bank")

# Together these are only on Access Bank's statements.
_IDENTITY_TITLES = ("YOUR BANK STATEMENT", "ACCESS BANK PLC")

_MASKED_RE = re.compile(r"(\d{3})\*+(\d{3})")
_AMOUNT_RE = re.compile(r"-?[\d,]+\.\d{2}")
_DAY_RE = re.compile(r"\d{2}/\d{2}/\d{4}")
_PERIOD_END_RE = re.compile(r"\bTO ([A-Z]+ \d{1,2})(?:ST|ND|RD|TH), (\d{4})")

# Where each column of the table ends, in points. Its cells have borders.
_COLUMNS = (
    ("post_date", 73.0),
    ("value_date", 123.5),
    ("narration", 293.4),
    ("ref", 392.0),
    ("debit", 448.5),
    ("credit", 506.2),
    ("balance", 567.5),
)
# The bank's address and page number are below this.
_FOOTER = 795.0
# Text this far apart is on the same line, in points.
_SAME_LINE = 2.5


@dataclass
class _Section:
    """One account's part."""

    masked: str
    currency: str = "NGN"
    in_table: bool = False
    rows: list[dict[str, str]] = field(default_factory=list)


def _fits(masked: str, number: str) -> bool:
    shown = _MASKED_RE.fullmatch(masked)
    return bool(shown and number.startswith(shown.group(1)) and number.endswith(shown.group(2)))


def _lines(runs: list[Run]) -> list[list[Run]]:
    """The page's text as lines from the top, each from the left."""
    lines: list[list[Run]] = []
    for run in sorted(runs, key=lambda r: r.y):
        if run.y >= _FOOTER:
            break
        if lines and run.y - lines[-1][0].y <= _SAME_LINE:
            lines[-1].append(run)
        else:
            lines.append([run])
    for line in lines:
        line.sort(key=lambda r: r.x)
    return lines


def _cells(line: list[Run]) -> dict[str, str]:
    cells: dict[str, str] = {}
    for run in line:
        name = next((name for name, end in _COLUMNS if run.x < end), None)
        if name is not None:
            cells[name] = f"{cells[name]} {run.text}" if name in cells else run.text
    return cells


def _sections(pages: list[list[Run]]) -> list[_Section]:
    sections: list[_Section] = []
    for page in pages:
        for line in _lines(page):
            label, value = line[0].text, line[1].text if len(line) > 1 else ""
            if label == "Account Number:":
                sections.append(_Section(masked=value))
            if not sections:
                continue
            section = sections[-1]
            if label == "Currency:":
                section.currency = value
            elif label == "Post Date":
                section.in_table = True
            elif section.in_table:
                cells = _cells(line)
                if _DAY_RE.fullmatch(cells.get("post_date", "")):
                    section.rows.append(cells)
                elif section.rows and cells.keys() <= {"narration", "ref"}:
                    # More of the row above. A reference is one code, broken anywhere.
                    row = section.rows[-1]
                    for name, gap in (("narration", " "), ("ref", "")):
                        if name in cells:
                            row[name] = f"{row.get(name, '')}{gap}{cells[name]}".strip()
    return sections


def _summary(first_page: list[Run], masked: str) -> tuple[int, int, int]:
    """The account's total debits, credits and closing balance, in kobo."""
    for line in _lines(first_page):
        if line[0].text == masked:
            amounts = [to_kobo(r.text) for r in line if _AMOUNT_RE.fullmatch(r.text)]
            if len(amounts) == 4:
                _, debits, credits, closing = amounts
                if debits is not None and credits is not None and closing is not None:
                    return debits, credits, closing
    raise ValueError("Access statement: no totals for the account")


def _transactions(section: _Section) -> list[ParsedTransaction]:
    """The rows as transactions, in the bank's order: oldest first."""
    times_seen: Counter[str] = Counter()
    transactions = []
    for row in section.rows:
        debit, credit = to_kobo(row.get("debit")), to_kobo(row.get("credit"))
        amount = debit or credit
        if not amount:
            continue
        kind = "debit" if debit else "credit"
        narration = row.get("narration")
        ref = row.get("ref")
        if not ref:
            made = f"{row['post_date']}|{kind}|{amount}|{narration}"
            ref = f"access-{hashlib.sha256(made.encode()).hexdigest()[:16]}"
        # A fee can have its payment's reference, and is another transaction.
        times_seen[ref] += 1
        if times_seen[ref] > 1:
            ref = f"{ref}-{times_seen[ref]}"
        transactions.append(
            ParsedTransaction(
                transaction_type=kind,
                amount_kobo=amount,
                account_last4=section.masked[-3:],
                balance_kobo=to_kobo(row.get("balance")),
                narration=narration,
                sender_email=None,
                transaction_ref=ref,
                transaction_date=datetime.strptime(row["post_date"], "%d/%m/%Y").replace(
                    tzinfo=WAT
                ),
                currency=section.currency,
            )
        )
    return transactions


def _closing_at(first_page: list[Run], transactions: list[ParsedTransaction]) -> datetime | None:
    """The end of the statement's last day."""
    day = max((t.transaction_date for t in transactions if t.transaction_date), default=None)
    period = next((m for r in first_page if (m := _PERIOD_END_RE.search(r.text))), None)
    if period:
        day = datetime.strptime(" ".join(period.groups()), "%B %d %Y").replace(tzinfo=WAT)
    return day + timedelta(days=1, microseconds=-1) if day else None


class _AccessBankStatementParser(StatementBankParser):
    def identify(
        self, content: bytes, email_body: str, password: str = ""
    ) -> tuple[str, str] | None:
        """Return ``(account_number, 'access')`` when *password*, an account's
        number, opens the file and is one of those it covers."""
        try:
            runs = next(read_pages(content, first_only=True, password=password), [])
        except ValueError:
            return None
        texts = {r.text for r in runs}
        if texts.issuperset(_IDENTITY_TITLES) and any(_fits(text, password) for text in texts):
            return password, _BANK.slug
        return None

    def parse(self, content: bytes, filename: str, password: str = "") -> ParsedStatement:
        """Parse the statement of the account whose number is *password*. Raises
        ``ValueError`` when what was read isn't what the statement says it has."""
        pages = list(read_pages(content, password=password))
        section = next((s for s in _sections(pages) if _fits(s.masked, password)), None)
        if section is None:
            raise ValueError("Access statement: nothing about the account")
        debits, credits, closing = _summary(pages[0], section.masked)

        transactions = _transactions(section)
        for kind, total in (("debit", debits), ("credit", credits)):
            if sum(t.amount_kobo for t in transactions if t.transaction_type == kind) != total:
                raise ValueError(f"Access statement: the {kind}s don't add up to their total")
        if transactions and transactions[-1].balance_kobo != closing:
            for transaction in transactions:
                transaction.balance_kobo = None
        return ParsedStatement(
            transactions=transactions,
            closing_balance_kobo=closing,
            closing_at=_closing_at(pages[0], transactions),
            day_only=True,
            made_refs=True,
        )


register_statement_parser(_BANK, _AccessBankStatementParser())
register_statement_password_fn(_BANK.slug, lambda number: number)
