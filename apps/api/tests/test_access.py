# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Access Bank's alerts, statements and receipts, laid out like the real ones.
Every name and number here is made up."""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any
from unittest.mock import patch
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.bank_account import BankAccount
from app.models.nudge import Nudge
from app.models.transaction import Transaction, TransactionSource
from app.models.user import User
from app.services import shared_files
from app.services.email_text import text_of
from app.services.ingestion import (
    ParsedReceipt,
    ParsedStatement,
    Party,
    ReceiptFile,
    derive_statement_password,
    identify_statement,
    parse_email_alert,
    probe_email_content,
)
from app.services.ingestion.banks.access.receipt import _AccessBankReceiptParser
from app.services.ingestion.channels.statement import parse_statement
from app.services.statements import import_statement
from tests.conftest import (
    PLAN_URL,
    TEST_PLAN_ID,
    TEST_USER_ID,
    TEST_USER_ID_2,
    make_account,
    make_user,
    signed_by,
)
from tests.pdfs import Text, make_pdf

LAGOS = ZoneInfo("Africa/Lagos")
NUMBER = "1230000567"
PAID_AT = datetime(2026, 5, 13, 20, 3, 36, tzinfo=LAGOS)
SESSION = "000014260513200336000000000001"


def _account(db: Session, slug: str = "access", number: str = NUMBER, **kw: Any) -> BankAccount:
    found = db.get(
        BankAccount,
        make_account(db, institution=slug, bank_slug=slug, account_number=number),
    )
    assert found is not None
    for name, value in kw.items():
        setattr(found, name, value)
    db.commit()
    return found


# ── Alerts ───────────────────────────────────────────────────────────────────


def _html(
    kind: str = "Debited",
    *,
    amount: str = "NGN 7,500.00",
    words: str = "MOBILE TRF TO GTB/for rent/ADA NGOZI OBI",
    ref: str = "000ABCD000000001",
    day: str = "13-May-2026",
    balance: str = "2,500.00",
) -> str:
    rows = "".join(
        f"<tr>\n<td valign='top'>\n   {label}\n</td>\n<td>\n   {value}\n</td></tr>"
        for label, value in (
            ("A/C Number", "123******567"),
            ("Account Name", "KEMI ADE"),
            ("Description", words),
            ("Reference Number", ref),
            ("Transaction Branch", "SOMEWHERE"),
            ("Transaction Date", day),
            ("Value Date", day),
            ("Available Balance", balance),
        )
    )
    return (
        "<html><head><title>Alert</title><style>td {color: red}</style></head><body>"
        f"<h2>Dear KEMI&nbsp;ADE,</h2><h3>Your account has been {kind}</h3>"
        f"<h1><span>{amount}</span></h1><!-- <h3>today at 2.15pm</h3> -->"
        f"<table>{rows}</table></body></html>"
    )


class TestAlerts:
    def _parse(self, body: str) -> Any:
        return parse_email_alert(body, "no_reply@accessbankplc.com")

    def test_its_html(self):
        alert = self._parse(text_of(_html()))
        assert (alert.transaction_type, alert.amount_kobo, alert.balance_kobo) == (
            "debit",
            750_000,
            250_000,
        )
        assert (alert.account_last4, alert.transaction_ref) == ("567", "000ABCD000000001")
        assert alert.narration == "MOBILE TRF TO GTB/for rent/ADA NGOZI OBI"
        assert alert.transaction_date == datetime(2026, 5, 13, tzinfo=LAGOS)
        assert alert.day_only

    def test_a_credit_and_a_balance_below_nothing(self):
        alert = self._parse(text_of(_html("Credited", balance="-12.50")))
        assert (alert.transaction_type, alert.balance_kobo) == ("credit", -1_250)

    def test_another_currency_is_said(self):
        assert self._parse(text_of(_html(amount="USD 20.00"))).currency == "USD"

    def test_a_label_without_a_value(self):
        assert self._parse(text_of(_html(words=""))).narration is None

    def test_forwarded_by_hand(self):
        """The text a mail app makes of it, with bold and empty lines."""
        body = text_of(_html()).replace("\n", "\n\n").replace("NGN 7,500.00", "*NGN 7,500.00*")
        found = probe_email_content(f"---------- Forwarded message ---------\n{body}")
        assert found is not None and found[0].slug == "access"
        assert self._parse(body).amount_kobo == 750_000

    def test_something_else_from_the_bank(self):
        with pytest.raises(ValueError):
            self._parse("Your account has been upgraded")


def test_html_as_text():
    html = "<p>One <b>bold</b>\n word</p><script>no()</script><td>a &amp; b</td><td></td>end"
    assert text_of(html) == "One bold word\na & b\nend"
    assert text_of("") == ""


class TestAlertsArriving:
    def _send(self, client: TestClient, html: str) -> dict:
        with patch.object(settings, "BANK_ALERT_WEBHOOK_SECRET", "s3cret"):
            resp = client.post(
                "/webhooks/bank-alerts",
                json={
                    "to": f"testuser-{TEST_USER_ID[:8]}@monimata.ng",
                    "from": "no_reply@accessbankplc.com",
                    "authentication": signed_by("accessbankplc.com"),
                    "subject": "AccessAlert Transaction Alert [Debit: 7,500.00 NGN]",
                    "body": None,
                    "html": html,
                },
                headers={"X-MoniMata-Secret": "s3cret"},
            )
        assert resp.status_code == 200, resp.text
        return resp.json()

    def test_one_with_only_html_is_recorded_as_it_happens(self, client: TestClient, db: Session):
        make_user(db)
        account = _account(db)
        now = datetime.now(LAGOS)
        assert self._send(client, _html(day=f"{now:%d-%b-%Y}"))["status"] == "ok"
        tx = db.query(Transaction).one()
        assert (tx.account_id, tx.amount) == (account.id, -7_500_000)
        assert abs(tx.date - now) < timedelta(minutes=1)

    def test_one_forwarded_later_is_on_its_own_day(self, client: TestClient, db: Session):
        make_user(db)
        _account(db)
        assert self._send(client, _html())["status"] == "ok"
        assert db.query(Transaction).one().date == datetime(2026, 5, 13, tzinfo=LAGOS)


# ── Statements ───────────────────────────────────────────────────────────────

COLUMNS = (33, 81, 126, 296, 425, 480, 540)
LABELS = (
    "Post Date",
    "Value Date",
    "Narration",
    "Ref/Cheque No.",
    "Debits",
    "Credits",
    "Balance",
)

# Day, narration lines, reference lines, debit, credit, balance.
Row = tuple[str, list[str], list[str], str, str, str]

RECEIVED: Row = (
    "08/05/2026",
    ["ADA NGOZI", "OBI/rent|KEMI ADE", "OKORO"],
    ["100004260508090000000000", "000001"],
    "",
    "3,500.00",
    "4,000.00",
)
CARD: Row = (
    "17/05/2026",
    ["WEB PYMT KITCHEN LAGOS NG"],
    ["0980000000000001"],
    "1,000.00",
    "",
    "3,000.00",
)
DUTY: Row = ("20/05/2026", ["FGN Stamp Duty for 1 txns"], [], "50.00", "", "2,950.00")


def _table(rows: list[Row], top: float, *, header: bool = True) -> list[Text]:
    texts: list[Text] = []
    if header:
        texts += [(x, top, label) for x, label in zip(COLUMNS, LABELS, strict=True)]
        top += 13
    for day, words, ref, debit, credit, balance in rows:
        cells = ([day], [day], words, ref, [debit], [credit], [balance])
        for x, lines in zip(COLUMNS, cells, strict=True):
            texts += [(x, top + 7 * i, line) for i, line in enumerate(lines) if line]
        top += 7 * max(len(words), len(ref), 1) + 6
    return texts


def _part(rows: list[Row], masked: str = "123****567") -> list[Text]:
    return [
        (36, 62, "YOUR ACCOUNT STATEMENT"),
        (36, 107, "Account Number:"),
        (120, 107, masked),
        (36, 155, "Currency:"),
        (120, 155, "NGN"),
        *_table(rows, 215),
    ]


def _first_page(
    *accounts: tuple[str, str, str, str, str], title: str = "ACCESS BANK PLC"
) -> list[Text]:
    texts: list[Text] = [
        (36, 62, "YOUR BANK STATEMENT"),
        (36, 76, "Period: MAY 1ST, 2026 TO MAY 31ST, 2026"),
        (310, 96, title),
    ]
    for i, amounts in enumerate(accounts):
        texts += [
            (x, 497 + 12 * i, text)
            for x, text in zip((37, 320, 390, 458, 540), amounts, strict=True)
        ]
        texts.append((88, 497 + 12 * i, "SAVINGS"))
    return texts


SUMMARY = ("123****567", "500.00", "1,050.00", "3,500.00", "2,950.00")


def _read(*pages: list[Text]) -> ParsedStatement:
    return parse_statement(make_pdf(list(pages)), "s.pdf", "access", NUMBER)


class TestStatements:
    def test_the_password_says_whose_it_is(self):
        """Only part of the number is printed."""
        pdf = make_pdf([_first_page(SUMMARY), _part([RECEIVED])])
        assert derive_statement_password("access", NUMBER) == NUMBER
        assert identify_statement(pdf, "", NUMBER) == (NUMBER, "access")
        assert identify_statement(pdf, "", "1230000568") is None
        assert identify_statement(pdf) is None

    def test_another_banks_is_not(self):
        pdf = make_pdf([_first_page(SUMMARY, title="OTHER BANK PLC")])
        assert identify_statement(pdf, "", NUMBER) is None

    def test_its_rows(self):
        statement = _read(_first_page(SUMMARY), _part([RECEIVED, CARD, DUTY]))
        assert [
            (t.transaction_type, t.amount_kobo, t.balance_kobo, t.narration)
            for t in statement.transactions
        ] == [
            ("credit", 350_000, 400_000, "ADA NGOZI OBI/rent|KEMI ADE OKORO"),
            ("debit", 100_000, 300_000, "WEB PYMT KITCHEN LAGOS NG"),
            ("debit", 5_000, 295_000, "FGN Stamp Duty for 1 txns"),
        ]
        refs = [t.transaction_ref or "" for t in statement.transactions]
        assert refs[:2] == ["100004260508090000000000000001", "0980000000000001"]
        assert refs[2].startswith("access-")
        assert statement.transactions[0].transaction_date == datetime(2026, 5, 8, tzinfo=LAGOS)
        assert statement.closing_balance_kobo == 295_000
        assert statement.closing_at is not None
        assert statement.closing_at.isoformat().startswith("2026-05-31T23:59:59")

    @pytest.mark.parametrize("header", [True, False])
    def test_a_table_over_two_pages(self, header: bool):
        statement = _read(
            _first_page(SUMMARY), _part([RECEIVED]), _table([CARD, DUTY], 60, header=header)
        )
        assert len(statement.transactions) == 3

    def test_rows_alike_are_each_kept(self):
        """Two charges of a day have no reference, and a fee has its payment's."""
        fee: Row = (*CARD[:3], "10.00", "", "0.00")
        totals = ("123****567", "0.00", "1,110.00", "0.00", "9.00")
        statement = _read(_first_page(totals), _part([CARD, fee, DUTY, DUTY]))
        refs = [t.transaction_ref for t in statement.transactions]
        assert refs[1] == f"{refs[0]}-2"
        assert refs[3] == f"{refs[2]}-2"

    def test_only_the_passwords_account_is_read(self):
        other = ("123****999", "0.00", "50.00", "0.00", "0.00")
        statement = _read(
            _first_page(other, SUMMARY),
            _part([DUTY], "123****999"),
            _part([RECEIVED, CARD, DUTY]),
        )
        assert len(statement.transactions) == 3
        assert statement.closing_balance_kobo == 295_000

    def test_a_wrong_opening_balance_leaves_the_rows_without_theirs(self):
        totals = ("123****567", "500.00", "1,050.00", "3,500.00", "3,590.00")
        statement = _read(_first_page(totals), _part([RECEIVED, CARD, DUTY]))
        assert {t.balance_kobo for t in statement.transactions} == {None}
        assert statement.closing_balance_kobo == 359_000

    def test_one_that_does_not_add_up_is_refused(self):
        with pytest.raises(ValueError, match="debits don't add up"):
            _read(_first_page(SUMMARY), _part([RECEIVED, CARD]))
        with pytest.raises(ValueError, match="nothing about the account"):
            _read(_first_page(SUMMARY), _part([RECEIVED], "123****999"))
        with pytest.raises(ValueError, match="no totals"):
            _read(_first_page(), _part([RECEIVED]))

    def test_an_alerts_transaction_is_matched_though_its_reference_is_another(self, db: Session):
        make_user(db)
        account = _account(db)
        tx = Transaction(
            plan_id=TEST_PLAN_ID,
            account=account,
            date=datetime(2026, 5, 17, 9, 30, tzinfo=LAGOS),
            amount=-1_000_000,
            type="debit",
            narration="WEB PYMT KITCHEN LAGOS NG",
            source=TransactionSource.bank_alert,
            external_ref="000ABCD000000001",
        )
        db.add(tx)
        db.commit()
        statement = _read(_first_page(SUMMARY), _part([RECEIVED, CARD, DUTY]))
        result = import_statement(db, account, statement, TEST_USER_ID)
        assert (result.matched, result.added) == (1, 2)
        assert tx.date == datetime(2026, 5, 17, 9, 30, tzinfo=LAGOS)


# ── Receipts ─────────────────────────────────────────────────────────────────

RECEIPT = f"""\
Transaction Receipt
Generated from AccessMore on 14/05/26 09:00:00
Transaction Amount N7,500
Transaction Type INTER-BANK
Transaction Date 2026-05-13 20:03:36
Sender KEMI ADE OKORO
MAMA PUT KITCHEN
Beneficiary 5040001234
Moniepoint MFB
Remark
Transaction Reference NXG{SESSION}
Session Id {SESSION}
Transaction Status Transfer Request Successful
Thank you for choosing Access Bank.
"""


def _file(text: str) -> ReceiptFile:
    receipt = ReceiptFile(b"%PDF-1.4")
    receipt.printed = receipt.text = text
    return receipt


def _receipt(recipient: Party | None = None) -> ParsedReceipt:
    read = _AccessBankReceiptParser().read(_file(RECEIPT))
    assert read is not None
    read.recipient = recipient or read.recipient
    return read


class TestReadingReceipts:
    def test_its_two_sides(self):
        assert _receipt() == ParsedReceipt(
            bank_slug="access",
            amount_kobo=750_000,
            sender=Party("KEMI ADE OKORO", None, "Access Bank", unnumbered=True),
            recipient=Party("MAMA PUT KITCHEN", "5040001234", "Moniepoint MFB"),
            when=PAID_AT,
            refs=[f"NXG{SESSION}", SESSION],
        )

    def test_kobo_a_remark_and_a_long_name(self):
        text = (
            RECEIPT.replace("N7,500", "N7,500.50")
            .replace("Remark", "Remark for the food")
            .replace("MAMA PUT KITCHEN", "MAMA PUT\nKITCHEN")
        )
        read = _AccessBankReceiptParser().read(_file(text))
        assert read is not None
        assert (read.amount_kobo, read.narration) == (750_050, "for the food")
        assert read.recipient.name == "MAMA PUT KITCHEN"

    @pytest.mark.parametrize(
        "text",
        [
            "",
            RECEIPT.replace("AccessMore", "Another"),
            RECEIPT.replace("Successful", "Failed"),
            RECEIPT.replace("N7,500", ""),
        ],
    )
    def test_what_isnt_one(self, text: str):
        assert _AccessBankReceiptParser().read(_file(text)) is None


class TestWhoseReceipt:
    """It has the sender's name, but never their account number."""

    TO_THE_USER = Party("OKORO KEMI ADE", "8010000567", "OPAY DIGITAL SERVICES LIMITED")

    @pytest.fixture(autouse=True)
    def user(self, db: Session) -> None:
        make_user(db)

    def _upload(self, client: TestClient, receipt: ParsedReceipt, **data: str) -> Any:
        with patch("app.routers.uploads.read_receipt", return_value=receipt):
            return client.post(
                f"{PLAN_URL}/uploads/receipt",
                files={"file": ("receipt.jpg", b"\xff\xd8\xff\xe0 picture", "image/jpeg")},
                data=data,
            )

    def test_what_the_user_paid(self, client: TestClient, db: Session):
        account = _account(db)
        draft = self._upload(client, _receipt()).json()["draft"]
        assert (draft["account_id"], draft["type"]) == (account.id, "debit")
        assert draft["narration"] == "Mama Put Kitchen"

    def test_to_their_own_account_is_a_transfer(self, client: TestClient, db: Session):
        access, opay = _account(db), _account(db, "opay", "8010000567")
        draft = self._upload(client, _receipt(self.TO_THE_USER)).json()["draft"]
        assert (draft["account_id"], draft["to_account_id"]) == (access.id, opay.id)

    def test_what_someone_else_at_the_bank_paid_them(self, client: TestClient, db: Session):
        _account(db)
        opay = _account(db, "opay", "8010000567")
        # A surname in common isn't enough.
        paid = Party("ADA OKORO", "8010000567", "OPAY DIGITAL SERVICES LIMITED")
        draft = self._upload(client, _receipt(paid)).json()["draft"]
        assert (draft["account_id"], draft["to_account_id"]) == (opay.id, None)
        assert draft["type"] == "credit"

    def test_no_account_at_the_bank(self, client: TestClient, db: Session):
        _account(db, "opay", "8010000567")
        response = self._upload(client, _receipt())
        assert response.status_code == 422
        assert "Add that account first" in response.json()["detail"]

    def test_a_closed_one(self, client: TestClient, db: Session):
        _account(db, closed_at=datetime.now(LAGOS))
        assert "Reopen it" in self._upload(client, _receipt()).json()["detail"]

    def test_several_accounts_there(self, client: TestClient, db: Session):
        _account(db)
        second = _account(db, number="1230000999")
        response = self._upload(client, _receipt())
        assert response.status_code == 422
        assert "which of your Access Bank accounts" in response.json()["detail"]
        # Read for a transaction, it's that one's account.
        tx = Transaction(
            plan_id=TEST_PLAN_ID,
            account=second,
            date=PAID_AT,
            amount=-7_500_000,
            type="debit",
            narration="Lunch",
            source=TransactionSource.manual,
        )
        db.add(tx)
        db.commit()
        draft = self._upload(client, _receipt(), transaction_id=str(tx.id)).json()["draft"]
        assert draft["account_id"] == second.id

    def test_two_peoples_accounts_there(self, client: TestClient, db: Session):
        make_user(db, TEST_USER_ID_2)
        _account(db, added_by=TEST_USER_ID_2)
        mine = _account(db, number="1230000999", added_by=TEST_USER_ID)
        draft = self._upload(client, _receipt()).json()["draft"]
        assert draft["account_id"] == mine.id

    def test_a_shared_one_that_could_be_several_is_told(self, db: Session):
        _account(db)
        _account(db, number="1230000999")
        user = db.get(User, TEST_USER_ID)
        assert user is not None
        with patch("app.services.shared_files.read_receipt", return_value=_receipt()):
            shared_files.read(db, user, b"\xff\xd8\xff\xe0 picture")
        told = db.query(Nudge).one()
        assert told.title == "Which account paid?"
        assert "Access Bank accounts" in told.message
        assert db.query(Transaction).count() == 0
