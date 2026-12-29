# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""OPay account statement parser (PDF).

A statement has a section for the Wallet Account and one for the Savings
Account (OWealth). Each starts with its totals, then a table::

    Trans. Time | Value Date | Description | Debit | Credit | Balance After |
    Channel | Transaction Reference

Cells are aligned left with the column's header, so the columns are found from
the header and not from fixed positions, which OPay changes. A cell's text can
take several lines, centred on the row's date.

MoniMata's account is the wallet and OWealth together, so moves between them,
and to and from OPay's savings pots (Spend & Save, SafeBox, Fixed), aren't
transactions.

A payment that failed is printed as a debit all the same, and isn't one either.

What was read is checked against the totals OPay prints. If they differ the
layout has changed, and nothing is imported.
"""

from __future__ import annotations

import logging
import re
from collections import Counter
from collections.abc import Iterable
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone

from app.services.ingestion.base import ParsedStatement, ParsedTransaction, StatementBankParser
from app.services.ingestion.pdf import Run, read_pages
from app.services.ingestion.registry import BankInfo, register_statement_parser

logger = logging.getLogger(__name__)

# West Africa Time, which has no daylight saving.
_WAT = timezone(timedelta(hours=1))

# Together these are only on OPay's statements. Its logo is a picture.
_IDENTITY_TITLES = ("Wallet Account", "Account Statement")

# Any of these in the email that brought it says it's from OPay.
_EMAIL_IDENTITY_SIGNALS = (
    "opay-nigeria.com",
    "opay-inc.com",
    "OPay Digital Services",
    "...Beyond Banking",
)

# How each column's header starts.
_COLUMNS = {
    "time": "Trans. Time",
    "value_date": "Value Date",
    "description": "Description",
    "debit": "Debit",
    "credit": "Credit",
    "balance": "Balance After",
    "channel": "Channel",
    "ref": "Transaction Ref",
}
_TIME_RE = re.compile(r"\d{1,2} [A-Z][a-z]{2} \d{4} \d{2}:\d{2}:\d{2}")
_AMOUNT_RE = re.compile(r"[\d,]+\.\d{2}")

# Text this far apart is on the same line, in points. Text without tall letters
# has a slightly lower middle.
_SAME_LINE = 2.5
# Lines of one row are at most this far apart, and rows further.
_ROW_LINES = 12.0
# A cell's text can start slightly left of its header's.
_COLUMN_SLACK = 3.0
# A total is printed at most this far under its label.
_UNDER = 20.0

# Moves to and from OPay's savings pots.
_POT_RE = re.compile(
    r"^(?:(?:Spend & Save|SafeBox|Fixed)\s+(?:Deposit|Withdrawal)\b|OWealth Deposit\s*\(from\b)",
    re.IGNORECASE,
)
# Moves between the wallet and OWealth, for one whose other half isn't there.
_OWEALTH_MOVE_RE = re.compile(
    r"^(?:OWealth Withdrawal|OWealth Deposit|Auto-save to OWealth)", re.IGNORECASE
)
# A wallet payment's money coming out of OWealth.
_FUNDING_RE = re.compile(r"^Withdrawal and Payment\s*$", re.IGNORECASE)

# A failed payment's money going back into OWealth.
_RETURN_RE = re.compile(r"^Withdrawal Payout Returned\b", re.IGNORECASE)
# How far a payment and its money coming out of OWealth can be from each other,
# and how long the money can take to go back.
_FUNDED_WITHIN = timedelta(minutes=10)
_RETURNED_WITHIN = timedelta(days=1)
_ROWS_TO_FUNDED = 10

_ADD_MONEY_RE = re.compile(r"^Add Money\b", re.IGNORECASE)
# How soon after a payment the money added for it arrives.
_ADDED_WITHIN = timedelta(minutes=5)
_ROWS_TO_ADDED = 4
_ROWS_TO_SETTLE = 4


@dataclass
class _Row:
    when: datetime
    description: str
    debit: int | None
    credit: int | None
    balance: int | None
    ref: str | None
    # A payment that didn't go through, so nothing left the account.
    failed: bool = False

    @property
    def change(self) -> int:
        if self.failed:
            return 0
        return (self.credit or 0) - (self.debit or 0)


@dataclass
class _Section:
    is_wallet: bool
    # The totals above the table, by label.
    totals: dict[str, str] = field(default_factory=dict)
    columns: dict[str, float] = field(default_factory=dict)
    cells: list[dict[str, str]] = field(default_factory=list)
    # The start of a row whose rest is on the next page.
    cut_off: dict[str, str] | None = None
    rows: list[_Row] = field(default_factory=list)


def _naira_to_kobo(text: str) -> int | None:
    """ "4,200.00" as 420000, or None for "--" and anything else."""
    text = text.replace("₦", "").strip()
    if not _AMOUNT_RE.fullmatch(text):
        return None
    return int(text.replace(",", "").replace(".", ""))


# ── Reading the pages ────────────────────────────────────────────────────────


def _lines(runs: Iterable[Run]) -> list[list[Run]]:
    """The runs as lines from the top, each from the left."""
    lines: list[list[Run]] = []
    for run in sorted(runs, key=lambda r: r.y):
        if lines and run.y - lines[-1][0].y <= _SAME_LINE:
            lines[-1].append(run)
        else:
            lines.append([run])
    for line in lines:
        line.sort(key=lambda r: r.x)
    return lines


def _header(line: list[Run]) -> dict[str, float] | None:
    """Where each column starts, when the line is a table's header."""
    found = {
        name: run.x
        for name, label in _COLUMNS.items()
        for run in line
        if run.text.startswith(label)
    }
    return found if len(found) == len(_COLUMNS) else None


def _title(line: list[Run]) -> str | None:
    """The section's name, when the line starts one."""
    name = line[0].text
    if name.endswith(" Account") and any(run.text.startswith("Period") for run in line[1:]):
        return name
    return None


def _under(runs: list[Run], label: Run) -> str:
    """The value printed under a label."""
    right = min((r.x for r in runs if r.x > label.x + 5 and abs(r.y - label.y) <= 1), default=1e9)
    below = [r for r in runs if 1 < r.y - label.y <= _UNDER and label.x - 3 <= r.x < right - 3]
    lines = _lines(below)
    return " ".join(r.text for r in lines[0]) if lines else ""


def _cells(lines: list[list[Run]], columns: dict[str, float]) -> dict[str, str]:
    cells: dict[str, list[str]] = {name: [] for name in columns}
    from_right = sorted(columns.items(), key=lambda c: -c[1])
    for line in lines:
        for run in line:
            name = next((n for n, x in from_right if run.x >= x - _COLUMN_SLACK), None)
            if name is not None:
                cells[name].append(run.text)
    # A reference is one long number or code, broken anywhere.
    return {name: ("" if name == "ref" else " ").join(text) for name, text in cells.items()}


def _parse_row(cells: dict[str, str]) -> _Row | None:
    debit, credit = _naira_to_kobo(cells["debit"]), _naira_to_kobo(cells["credit"])
    if (debit is None) == (credit is None):
        return None
    try:
        when = datetime.strptime(cells["time"], "%d %b %Y %H:%M:%S").replace(tzinfo=_WAT)
    except ValueError:
        return None
    return _Row(
        when=when,
        description=re.sub(r"\s+", " ", cells["description"]).strip(),
        debit=debit,
        credit=credit,
        balance=_naira_to_kobo(cells["balance"]),
        ref=cells["ref"].strip() or None,
    )


def _add_lines(section: _Section, lines: list[list[Run]]) -> None:
    """Add a page's part of the section's table, which has no header or title."""
    groups: list[list[list[Run]]] = []
    for line in lines:
        if groups and line[0].y - groups[-1][-1][0].y <= _ROW_LINES:
            groups[-1].append(line)
        else:
            groups.append([line])
    for i, group in enumerate(groups):
        cells = _cells(group, section.columns)
        if _TIME_RE.fullmatch(cells["time"]):
            if section.cut_off is not None:
                _join(section.cut_off, cells, into=cells)
            section.cells.append(cells)
            section.cut_off = None
        # Text without a time is part of a row the page's end cut in two.
        elif i == 0 and section.cells:
            _join(section.cells[-1], cells, into=section.cells[-1])
        elif i == len(groups) - 1:
            section.cut_off = cells


def _join(first: dict[str, str], then: dict[str, str], *, into: dict[str, str]) -> None:
    """Put together the two cells that can take several lines."""
    into["description"], into["ref"] = (
        f"{first['description']} {then['description']}",
        first["ref"] + then["ref"],
    )


def _read_sections(content: bytes) -> list[_Section]:
    sections: list[_Section] = []
    for runs in read_pages(content):
        waiting: list[list[Run]] = []

        for line in _lines(runs):
            title, columns = _title(line), _header(line)
            if (title is not None or columns is not None) and waiting:
                _add_lines(sections[-1], waiting)
                waiting = []
            if title is not None:
                sections.append(_Section(is_wallet=title.startswith("Wallet")))
            elif not sections:
                continue
            elif columns is not None:
                sections[-1].columns = columns
            elif not sections[-1].columns:
                for run in line:
                    if re.match(r"(?:Total|Opening|Closing|Debit|Credit)\b", run.text):
                        sections[-1].totals[run.text] = _under(runs, run)
            else:
                waiting.append(line)
        if waiting:
            _add_lines(sections[-1], waiting)
    for section in sections:
        section.rows = [row for cells in section.cells if (row := _parse_row(cells))]
    return sections


def _check(section: _Section) -> None:
    """Raise ``ValueError`` unless the rows are the ones OPay counted.

    OPay counts failed payments, but leaves them out of the total. The rows'
    debits can come to less than it: see ``_find_amounts``, and moves into Fixed
    savings have no row at all.
    """
    name = "wallet" if section.is_wallet else "savings"
    debits = [r.debit for r in section.rows if r.debit is not None]
    credits = [r.credit for r in section.rows if r.credit is not None]
    counts = (section.totals.get("Debit Count"), section.totals.get("Credit Count"))
    if counts != (str(len(debits)), str(len(credits))):
        raise ValueError(f"OPay statement: the {name} rows aren't as many as it says")
    total_debit = _naira_to_kobo(section.totals.get("Total Debit", ""))
    if (
        total_debit is None
        or sum(debits) - sum(r.debit or 0 for r in section.rows if r.failed) > total_debit
        or sum(credits) != _naira_to_kobo(section.totals.get("Total Credit", ""))
    ):
        raise ValueError(f"OPay statement: the {name} rows don't add up to its totals")


# ── What the rows mean ───────────────────────────────────────────────────────


def _mark_failed(rows: list[_Row]) -> None:
    """Mark the payments that didn't go through.

    OPay prints one like any other payment, then the money coming out of OWealth
    for it, then that money going back. Some returns have no payment printed.
    """
    unfunded: list[_Row] = []
    # The money that came out of OWealth, each with its payment once it's known.
    funded: list[tuple[_Row, _Row | None]] = []
    for row in rows:
        if row.credit and _FUNDING_RE.match(row.description):
            payment = next(
                (
                    p
                    for p in reversed(unfunded)
                    # The balance is the payment's amount when the wallet had
                    # some of it.
                    if p.debit in (row.credit, row.balance) and row.when - p.when <= _FUNDED_WITHIN
                ),
                None,
            )
            if payment is not None:
                unfunded.remove(payment)
            funded.append((row, payment))
        elif row.debit and _RETURN_RE.match(row.description):
            for i in range(len(funded) - 1, -1, -1):
                funding, payment = funded[i]
                if row.when - funding.when > _RETURNED_WITHIN:
                    break
                if funding.credit == row.debit:
                    if payment is not None:
                        payment.failed = True
                    del funded[i]
                    break
        elif row.debit:
            # Rows of the same second can be out of order.
            if (
                funded
                and funded[-1][1] is None
                and funded[-1][0].when == row.when
                and row.debit in (funded[-1][0].credit, funded[-1][0].balance)
            ):
                funded[-1] = (funded[-1][0], row)
            else:
                unfunded.append(row)
                del unfunded[:-_ROWS_TO_FUNDED]


def _was_spent(rows: list[_Row], added: int) -> bool:
    """Whether the balances after money was added show it had already gone."""
    top_up = rows[added]
    if top_up.balance is None:
        return False
    expected = top_up.balance - top_up.change
    credits = {0}
    for row in rows[added + 1 : added + 1 + _ROWS_TO_SETTLE]:
        expected += row.change
        credits.add(row.credit or 0)
        # Rows of the same second can be out of order, so the balance can have
        # a credit in it that the payment it was for has already used.
        if row.balance is not None and row.balance - expected in credits:
            return True
    return False


def _find_amounts(rows: list[_Row]) -> None:
    """Give payments printed as 0.00 their amount.

    OPay prints 0.00 for one paid by adding money from a card or bank at that
    moment. The money added is the next such row, and it's the amount only when
    the balance shows it went straight out again.
    """
    used: set[int] = set()
    for i, row in enumerate(rows):
        if row.debit != 0 or row.description.startswith("VAT"):
            continue
        for j in range(i + 1, min(i + 1 + _ROWS_TO_ADDED, len(rows))):
            top_up = rows[j]
            if top_up.when - row.when > _ADDED_WITHIN:
                break
            if j in used or not top_up.credit or not _ADD_MONEY_RE.match(top_up.description):
                continue
            if _was_spent(rows, j):
                row.debit = top_up.credit
                used.add(j)
            break


def _is_move(row: _Row, mirrored: set[tuple[str | None, int]]) -> bool:
    """Whether the money stayed within OPay."""
    return (
        (row.ref, -row.change) in mirrored
        or _POT_RE.match(row.description) is not None
        or _OWEALTH_MOVE_RE.match(row.description) is not None
        or (row.credit is not None and _FUNDING_RE.match(row.description) is not None)
    )


def _transactions(
    wallet: list[_Row], savings: list[_Row], account_last4: str | None
) -> list[ParsedTransaction]:
    """What came into and left OPay, oldest first."""
    # Both halves of a move have the same reference, whatever OPay calls it.
    halves: list[set[tuple[str | None, int]]] = [
        {(r.ref, r.change) for r in rows if r.ref} for rows in (savings, wallet)
    ]
    kept = [
        row
        for rows, mirrored in zip((wallet, savings), halves, strict=True)
        for row in rows
        # A payment whose amount isn't known is left out. At 0.00 it would stand
        # in the way of its own alert.
        if row.change and not _is_move(row, mirrored)
    ]
    kept.sort(key=lambda r: r.when)

    times_seen: Counter[str] = Counter()
    transactions = []
    for row in kept:
        ref = row.ref
        if ref is not None:
            # A fee can have its payment's reference, and is another transaction.
            times_seen[ref] += 1
            if times_seen[ref] > 1:
                ref = f"{ref}-{times_seen[ref]}"
        transactions.append(
            ParsedTransaction(
                transaction_type="debit" if row.change < 0 else "credit",
                amount_kobo=abs(row.change),
                account_last4=account_last4,
                balance_kobo=row.balance,
                narration=row.description or None,
                sender_email=None,
                transaction_ref=ref,
                transaction_date=row.when,
            )
        )
    return transactions


# ── Parser ───────────────────────────────────────────────────────────────────


def _account_number(runs: list[Run]) -> str | None:
    label = next((r for r in runs if r.text == "Account Number"), None)
    number = _under(runs, label) if label else ""
    return number if re.fullmatch(r"\d{10}", number) else None


class _OPayStatementParser(StatementBankParser):
    def identify(
        self, content: bytes, email_body: str, password: str = ""
    ) -> tuple[str, str] | None:
        """Return ``(account_number, 'opay')`` if this file is an OPay statement.

        Either the email that brought it or the first page must say OPay made
        it, and the first page must have the account number.
        """
        try:
            runs = next(read_pages(content, first_only=True), [])
        except ValueError:
            return None
        titles = {r.text for r in runs}
        if not (
            any(signal in email_body for signal in _EMAIL_IDENTITY_SIGNALS)
            or titles.issuperset(_IDENTITY_TITLES)
        ):
            return None
        number = _account_number(runs)
        return (number, "opay") if number else None

    def parse(self, content: bytes, filename: str, password: str = "") -> ParsedStatement:
        """Parse an OPay account statement. Raises ``ValueError`` when what was
        read isn't what the statement says it has."""
        sections = _read_sections(content)
        if not any(s.is_wallet for s in sections):
            raise ValueError("OPay statement: no Wallet Account section")
        for section in sections:
            if section.is_wallet:
                _mark_failed(section.rows)
            _check(section)

        # The filename can be changed on the way, so the number is the PDF's own.
        number = _account_number(next(read_pages(content, first_only=True), []))
        wallet = [r for s in sections if s.is_wallet for r in s.rows]
        savings = [r for s in sections if not s.is_wallet for r in s.rows]
        _find_amounts(wallet)
        unknown = sum(r.debit == 0 and not r.description.startswith("VAT") for r in wallet)
        if unknown:
            logger.warning("OPay statement: %d payments printed without an amount", unknown)

        transactions = _transactions(wallet, savings, number[-4:] if number else None)
        if len(sections) > 1:
            # Each row's balance is only its section's half of the account's.
            for transaction in transactions:
                transaction.balance_kobo = None
        closing = [_naira_to_kobo(s.totals.get("Closing Balance", "")) for s in sections]
        return ParsedStatement(
            transactions=transactions,
            closing_balance_kobo=(
                None if None in closing else sum(c for c in closing if c is not None)
            ),
            closing_at=max((r.when for r in (*wallet, *savings)), default=None),
        )


register_statement_parser(
    BankInfo(slug="opay", display_name="OPay"),
    _OPayStatementParser(),
)
