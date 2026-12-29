# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""OPay statements, read from small PDFs laid out like the real ones."""

from __future__ import annotations

import pytest

from app.services.ingestion import ParsedStatement, ParsedTransaction, identify_statement
from app.services.ingestion.channels.statement import parse_statement

LABELS = (
    "Trans. Time",
    "Value Date",
    "Description",
    "Debit",
    "Credit",
    "Balance After",
    "Channel",
    "Transaction Reference",
)
COLUMNS = (56, 123, 164, 290, 331, 372, 420, 461)

Text = tuple[float, float, str]
# Time, description lines, debit, credit, balance, reference.
Row = tuple[str, list[str], str, str, str, str]


def _escaped(text: str) -> str:
    return text.replace("(", r"\(").replace(")", r"\)")


def _pdf(pages: list[list[Text]]) -> bytes:
    """A PDF with each text at its place, measured from the top left."""
    objects = ["<< /Type /Catalog /Pages 2 0 R >>", ""]
    objects.append("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")
    kids = []
    for page in pages:
        drawn = "\n".join(f"BT /F1 5 Tf {x} {792 - y} Td ({_escaped(t)}) Tj ET" for x, y, t in page)
        objects.append(f"<< /Length {len(drawn)} >>\nstream\n{drawn}\nendstream")
        objects.append(
            "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
            f"/Resources << /Font << /F1 3 0 R >> >> /Contents {len(objects)} 0 R >>"
        )
        kids.append(f"{len(objects)} 0 R")
    objects[1] = f"<< /Type /Pages /Kids [{' '.join(kids)}] /Count {len(kids)} >>"
    out, places = "%PDF-1.4\n", []
    for number, body in enumerate(objects, 1):
        places.append(len(out))
        out += f"{number} 0 obj\n{body}\nendobj\n"
    table = len(out)
    out += f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n"
    out += "".join(f"{place:010} 00000 n \n" for place in places)
    out += f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{table}\n%%EOF"
    return out.encode()


def _sum(rows: list[Row], column: int) -> tuple[str, str]:
    amounts = [r[column] for r in rows if r[column] != "--"]
    return f"{sum(float(a.replace(',', '')) for a in amounts):,.2f}", str(len(amounts))


def _section(
    title: str,
    rows: list[Row],
    top: float,
    *,
    columns: tuple[int, ...] = COLUMNS,
    closing: str = "0.00",
    total_debit: str | None = None,
    debit_count: str | None = None,
) -> list[Text]:
    debits, credits = _sum(rows, 2), _sum(rows, 3)
    texts: list[Text] = [(51, top, title), (220, top, "Period: 01 May 2026 - 31 May 2026")]
    for y, values in (
        (
            top + 20,
            (
                ("Opening Balance", "0.00"),
                ("Total Debit", total_debit or debits[0]),
                ("Debit Count", debit_count or debits[1]),
            ),
        ),
        (
            top + 47,
            (
                ("Closing Balance", closing),
                ("Total Credit", credits[0]),
                ("Credit Count", credits[1]),
            ),
        ),
    ):
        for x, (label, value) in zip((51, 220, 388), values, strict=True):
            texts += [(x, y, label), (x, y + 10, value)]
    texts += [(x, top + 82, label) for x, label in zip(columns, LABELS, strict=True)]
    y = top + 102
    for row in rows:
        texts += _row(row, y, columns)
        y += 9 * len(row[1]) + 12
    return texts


def _row(row: Row, top: float, columns: tuple[int, ...] = COLUMNS) -> list[Text]:
    """A row, with its description's lines centred on the rest."""
    time, description, debit, credit, balance, ref = row
    middle = top + 9 * (len(description) - 1) / 2
    cells = (time, time[:11], None, debit, credit, balance, "Mobile", ref)
    return [(x, middle, c) for x, c in zip(columns, cells, strict=True) if c is not None] + [
        (columns[2], top + 9 * i, line) for i, line in enumerate(description)
    ]


TOP: list[Text] = [
    (241, 92, "Account Statement"),
    (54, 131, "Account Name"),
    (220, 131, "Account Number"),
    (54, 141, "ADA NGOZI OBI"),
    (220, 141, "9010001234"),
]


def _read(*pages: list[Text]) -> ParsedStatement:
    return parse_statement(_pdf([TOP + pages[0], *pages[1:]]), "statement.pdf", "opay")


def _brief(tx: ParsedTransaction) -> tuple[str, int, str | None]:
    return tx.transaction_type, tx.amount_kobo, tx.narration


RECEIVED: Row = (
    "10 May 2026 09:00:00",
    ["Transfer from KEMI BELLO |", "Palmpay | 810****574 | KEMI BELLO:", "8100000574"],
    "--",
    "2,000.00",
    "2,000.00",
    "A1",
)
DATA: Row = (
    "10 May 2026 09:05:00",
    ["Mobile Data | 8030001234 | MTN"],
    "500.00",
    "--",
    "1,500.00",
    "A2",
)


def test_it_is_known_from_its_first_page():
    pdf = _pdf([TOP + _section("Wallet Account", [RECEIVED], 180)])
    assert identify_statement(pdf) == ("9010001234", "opay")


def test_another_banks_is_not():
    assert identify_statement(_pdf([[(51, 100, "Statement of Account")]])) is None
    assert identify_statement(b"%PDF-1.4 broken") is None


def test_rows_are_read_with_descriptions_of_several_lines():
    """A description's "Mobile" isn't the channel column's."""
    statement = _read(_section("Wallet Account", [RECEIVED, DATA], 180, closing="1,500.00"))
    assert [_brief(t) for t in statement.transactions] == [
        (
            "credit",
            200_000,
            "Transfer from KEMI BELLO | Palmpay | 810****574 | KEMI BELLO: 8100000574",
        ),
        ("debit", 50_000, "Mobile Data | 8030001234 | MTN"),
    ]
    first = statement.transactions[0]
    assert (first.transaction_ref, first.balance_kobo, first.account_last4) == (
        "A1",
        200_000,
        "1234",
    )
    assert first.transaction_date is not None
    assert first.transaction_date.isoformat() == "2026-05-10T09:00:00+01:00"
    assert statement.closing_balance_kobo == 150_000


def test_columns_are_wherever_the_header_puts_them():
    moved = (40, 110, 150, 300, 345, 390, 435, 480)
    statement = _read(_section("Wallet Account", [RECEIVED, DATA], 200, columns=moved))
    assert [t.amount_kobo for t in statement.transactions] == [200_000, 50_000]
    assert [t.transaction_ref for t in statement.transactions] == ["A1", "A2"]


@pytest.mark.parametrize("lines_before", [1, 2])
def test_a_row_cut_in_two_by_the_page_is_one(lines_before: int):
    whole = _section("Wallet Account", [DATA, RECEIVED], 180)
    lines = _row(RECEIVED, 0)
    body = [t for t in whole if t not in _row(RECEIVED, 180 + 102 + 21)]
    described = [t for t in lines if t[0] == COLUMNS[2]]
    rest = [t for t in lines if t[0] != COLUMNS[2]]
    before, after = described[:lines_before], described[lines_before:]
    # The rest of the row is on either page.
    for first, second in ((before, rest + after), (rest + before, after)):
        statement = _read(
            body + [(x, 730 + y, t) for x, y, t in first],
            [(x, 40 + y, t) for x, y, t in second],
        )
        assert [t.narration for t in statement.transactions] == [
            "Transfer from KEMI BELLO | Palmpay | 810****574 | KEMI BELLO: 8100000574",
            "Mobile Data | 8030001234 | MTN",
        ]


def test_moves_within_opay_are_not_transactions():
    wallet: list[Row] = [
        RECEIVED,
        ("10 May 2026 09:10:00", ["Spend & Save Deposit"], "100.00", "--", "1,900.00", "S1"),
        ("10 May 2026 09:11:00", ["SafeBox Deposit"], "400.00", "--", "1,500.00", "S2"),
        (
            "10 May 2026 22:00:00",
            ["Auto-save to OWealth", "Balance"],
            "1,500.00",
            "--",
            "0.00",
            "M1",
        ),
        ("11 May 2026 08:00:00", ["Transfer to EMEKA EZE"], "700.00", "--", "0.00", "A3"),
        ("11 May 2026 08:00:01", ["Withdrawal and Payment"], "--", "700.00", "700.00", "M2"),
        # Called something new, but both halves have its reference.
        ("11 May 2026 09:00:00", ["Sent to savings"], "50.00", "--", "0.00", "M3"),
    ]
    savings: list[Row] = [
        (
            "10 May 2026 22:00:00",
            ["Auto-save to OWealth", "Balance"],
            "--",
            "1,500.00",
            "1,500.00",
            "M1",
        ),
        ("11 May 2026 02:00:00", ["OWealth Interest Earned"], "--", "0.45", "1,500.45", "I1"),
        ("11 May 2026 08:00:01", ["Withdrawal and Payment"], "700.00", "--", "800.45", "M2"),
        ("11 May 2026 09:00:00", ["Sent to savings"], "--", "50.00", "850.45", "M3"),
        ("12 May 2026 08:00:00", ["SafeBox Withdrawal"], "400.00", "--", "--", "P1"),
        (
            "12 May 2026 08:00:01",
            ["OWealth Deposit(from", "SafeBox)"],
            "--",
            "400.00",
            "1,250.45",
            "P2",
        ),
    ]
    statement = _read(
        _section("Wallet Account", wallet, 180),
        _section("Savings Account", savings, 60, closing="1,250.45"),
    )
    assert [_brief(t)[:2] for t in statement.transactions] == [
        ("credit", 200_000),
        ("credit", 45),
        ("debit", 70_000),
    ]
    # Each row's balance is only half of the account's.
    assert {t.balance_kobo for t in statement.transactions} == {None}
    assert statement.closing_balance_kobo == 125_045


class TestPrintedWithoutAnAmount:
    """OPay prints 0.00 for a payment made by adding the money at that moment."""

    PAYMENT: Row = (
        "10 May 2026 12:00:00",
        ["Transfer to EMEKA EZE"],
        "0.00",
        "--",
        "0.00",
        "A1",
    )
    ADDED: Row = (
        "10 May 2026 12:00:06",
        ["Add Money-Bank Card | Kuda"],
        "--",
        "2,000.00",
        "2,000.00",
        "A2",
    )

    def _debits(self, *rows: Row) -> list[int]:
        statement = _read(
            _section(
                "Wallet Account", [self.PAYMENT, self.ADDED, *rows], 180, total_debit="9,999.00"
            )
        )
        return [t.amount_kobo for t in statement.transactions if t.transaction_type == "debit"]

    def test_it_is_what_was_added(self):
        later: Row = ("11 May 2026 08:00:00", ["Refund"], "--", "30.00", "30.00", "A3")
        assert self._debits(later) == [200_000]

    def test_rows_of_the_same_second_can_be_out_of_order(self):
        assert self._debits(
            ("10 May 2026 12:00:09", ["Spend & Save Deposit"], "100.00", "--", "0.00", "S1"),
            ("10 May 2026 12:00:09", ["Withdrawal and Payment"], "--", "100.00", "100.00", "M1"),
        ) == [200_000]

    def test_it_is_left_out_when_the_money_stayed(self):
        later: Row = ("11 May 2026 08:00:00", ["Refund"], "--", "30.00", "2,030.00", "A3")
        assert self._debits(later) == []


def test_a_fee_with_its_payments_reference_is_kept():
    paid: Row = ("10 May 2026 10:00:00", ["Transfer to EMEKA EZE"], "509.30", "--", "0.70", "A9")
    vat: Row = ("10 May 2026 10:00:01", ["VAT on Transfer Fee"], "0.70", "--", "0.00", "A9")
    statement = _read(_section("Wallet Account", [paid, vat], 180))
    assert [t.transaction_ref for t in statement.transactions] == ["A9", "A9-2"]


def test_a_statement_that_does_not_add_up_is_refused():
    with pytest.raises(ValueError, match="aren't as many"):
        _read(_section("Wallet Account", [RECEIVED, DATA], 180, debit_count="2"))
    with pytest.raises(ValueError, match="don't add up"):
        _read(_section("Wallet Account", [RECEIVED, DATA], 180, total_debit="499.00"))
    with pytest.raises(ValueError, match="no Wallet Account"):
        _read([(51, 300, "Something else")])
