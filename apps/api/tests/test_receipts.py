# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Receipts: what each bank's says, whose account it is, and finding the
transaction it's of. Every name and number here is made up."""

from __future__ import annotations

import io
from datetime import UTC, datetime, timedelta
from typing import Any
from unittest.mock import patch
from uuid import uuid4
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy.orm import Session

from app.models.bank_account import BankAccount
from app.models.transaction import Transaction, TransactionSource
from app.services.expected import stand_in_for
from app.services.ingestion import (
    ParsedReceipt,
    ParsedStatement,
    ParsedTransaction,
    Party,
    ReceiptFile,
)
from app.services.ingestion.banks.firstbank.receipt import _FirstBankReceiptParser
from app.services.ingestion.banks.opay.receipt import _OPayReceiptParser
from app.services.ingestion.registry import bank_named
from app.services.statements import import_statement
from tests.conftest import (
    PLAN_URL,
    PLAN_URL_2,
    TEST_PLAN_ID,
    TEST_USER_ID,
    make_account,
    make_category,
    make_group,
    make_user,
)

LAGOS = ZoneInfo("Africa/Lagos")
PAID_AT = datetime(2026, 5, 13, 20, 3, 36, tzinfo=LAGOS)
OPAY_REF = "260513010100200093620823"
SESSION = "100004260513190341164000853627"

OPAY = f"""\
<) Pay Transaction Receipt
₦7,500.00
Successful
May 13th, 2026 20:03:36

Recipient Details POS Transfer-MAMA PUT KITCHEN

MONIE POINT | 5040001234
Sender Details KEMI ADE

OPay | 801****567
Transaction No. {OPAY_REF[:19]} {OPAY_REF[19:]}
Session ID {SESSION}
"""

FIRSTBANK = """\
FirstBank
Transaction Receipt
Successful
# 7,000.00
Seven Thousand Naira Only
May 13, 2026 20:03:36
From: *****01234
Sender Name: ADA NGOZI OBI
Beneficiary Name: KEMI ADE
Account No: 1230000567
Bank: ACCESS BANK PLC
Transaction Type: Interbank Transfer
Reference No: UPF044260513200336000200013000
Narration: for the food
"""


def _file(text: str) -> ReceiptFile:
    receipt = ReceiptFile(b"%PDF-1.4")
    receipt.printed = receipt.text = text
    return receipt


class TestReading:
    def test_opays_two_sides(self):
        read = _OPayReceiptParser().read(_file(OPAY))
        assert read == ParsedReceipt(
            bank_slug="opay",
            amount_kobo=750_000,
            sender=Party("KEMI ADE", "801****567", "OPay"),
            recipient=Party("MAMA PUT KITCHEN", "5040001234", "MONIE POINT"),
            when=PAID_AT,
            refs=[OPAY_REF, SESSION],
        )

    def test_firstbanks_two_sides(self):
        read = _FirstBankReceiptParser().read(_file(FIRSTBANK))
        assert read == ParsedReceipt(
            bank_slug="firstbank",
            amount_kobo=700_000,
            sender=Party("ADA NGOZI OBI", "*01234", "First Bank"),
            recipient=Party("KEMI ADE", "1230000567", "ACCESS BANK PLC"),
            when=PAID_AT,
            refs=["UPF044260513200336000200013000"],
            narration="for the food",
        )

    @pytest.mark.parametrize("text", ["", "A shopping list", OPAY.replace("Successful", "Failed")])
    def test_what_isnt_a_receipt(self, text: str):
        assert _OPayReceiptParser().read(_file(text)) is None
        assert _FirstBankReceiptParser().read(_file(text)) is None

    def test_a_pdf_of_a_picture_is_read_as_a_picture(self, monkeypatch: pytest.MonkeyPatch):
        monkeypatch.setattr(ReceiptFile, "ocr", lambda *args, **kwargs: OPAY)
        made = io.BytesIO()
        Image.new("RGB", (540, 950), "white").save(made, "PDF")
        receipt = ReceiptFile(made.getvalue())
        assert receipt.printed == ""
        # As large as a photo of it would be, for the small print.
        assert receipt.image.width == 1200
        assert receipt.text == OPAY

    @pytest.mark.parametrize(
        ("printed", "slug"),
        [
            ("ACCESS BANK PLC", "access"),
            ("FirstBank", "firstbank"),
            ("First Bank Of Nigeria", "firstbank"),
            ("OPay", "opay"),
            ("MONIE POINT", None),
            ("First City Monument Bank", None),
            (None, None),
        ],
    )
    def test_naming_a_bank(self, printed: str | None, slug: str | None):
        bank = bank_named(printed)
        assert (bank.slug if bank else None) == slug


@pytest.fixture
def user(db: Session) -> str:
    return make_user(db)


def _account(db: Session, slug: str, number: str) -> BankAccount:
    found = db.get(
        BankAccount,
        make_account(db, institution=slug, bank_slug=slug, account_number=number),
    )
    assert found is not None
    return found


@pytest.fixture
def opay(db: Session, user: str) -> BankAccount:
    return _account(db, "opay", "8010000567")


def _receipt(**changes: Any) -> ParsedReceipt:
    """₦7,500 from the user's OPay account to a kitchen."""
    values: dict[str, Any] = {
        "bank_slug": "opay",
        "amount_kobo": 750_000,
        "sender": Party("KEMI ADE", "801****567", "OPay"),
        "recipient": Party("MAMA PUT KITCHEN", "5040001234", "MONIE POINT"),
        "when": PAID_AT,
        "refs": [OPAY_REF, SESSION],
    }
    return ParsedReceipt(**(values | changes))


def _upload(
    client: TestClient, receipt: ParsedReceipt | None, *, url: str = PLAN_URL, **data: str
) -> Any:
    with patch("app.routers.uploads.read_receipt", return_value=receipt):
        return client.post(
            f"{url}/uploads/receipt",
            files={"file": ("receipt.jpg", b"\xff\xd8\xff\xe0 picture", "image/jpeg")},
            data=data,
        )


def _tx(db: Session, account: BankAccount, naira: int, when: datetime, **kw: Any) -> Transaction:
    kw.setdefault("source", TransactionSource.bank_alert)
    kw.setdefault("narration", "Mama Put Kitchen")
    tx = Transaction(
        plan_id=TEST_PLAN_ID,
        account=account,
        date=when,
        amount=naira * 1000,
        type="debit" if naira < 0 else "credit",
        **kw,
    )
    db.add(tx)
    db.commit()
    return tx


class TestWhoseItIs:
    def test_money_out(self, client: TestClient, db: Session, opay: BankAccount):
        body = _upload(client, _receipt()).json()
        assert body["transaction_id"] is None
        draft = body["draft"]
        assert datetime.fromisoformat(draft.pop("date")) == PAID_AT
        assert draft == {
            "account_id": opay.id,
            "to_account_id": None,
            "type": "debit",
            "amount": 7_500_000,
            "narration": "Mama Put Kitchen",
            "reference": OPAY_REF,
        }
        assert db.query(Transaction).count() == 0

    def test_the_payers_receipt_is_money_in_at_another_bank(
        self, client: TestClient, db: Session, user: str
    ):
        access = _account(db, "access", "1230000567")
        theirs = _FirstBankReceiptParser().read(_file(FIRSTBANK))
        draft = _upload(client, theirs).json()["draft"]
        assert (draft["account_id"], draft["type"]) == (access.id, "credit")
        assert draft["narration"] == "Ada Ngozi Obi · for the food"

    def test_both_sides_the_users_is_a_transfer(
        self, client: TestClient, db: Session, opay: BankAccount
    ):
        access = _account(db, "access", "1230000567")
        to_self = _receipt(recipient=Party("KEMI ADE", "1230000567", "Access Bank"))
        draft = _upload(client, to_self).json()["draft"]
        assert (draft["account_id"], draft["to_account_id"]) == (opay.id, access.id)

    @pytest.mark.parametrize(
        "sender",
        [
            Party("SOMEONE ELSE", "802****567", "OPay"),  # another number
            Party("KEMI ADE", "801****567", "MONIE POINT"),  # another bank's
            Party("KEMI ADE", None, "OPay"),  # not readable
            Party("KEMI ADE", "*67", "OPay"),  # too little to go by
        ],
    )
    def test_no_account_of_the_plans(self, client: TestClient, opay: BankAccount, sender: Party):
        response = _upload(client, _receipt(sender=sender))
        assert response.status_code == 422
        assert "Add that account first" in response.json()["detail"]

    def test_the_same_number_at_another_bank_is_another_account(
        self, client: TestClient, opay: BankAccount
    ):
        theirs = _receipt(sender=Party("X", "8010000567", "Access Bank"))
        assert _upload(client, theirs).status_code == 422
        # A bank MoniMata doesn't know by that name could be the account's.
        theirs = _receipt(sender=Party("X", "08010000567", "O Pay Digital"))
        assert _upload(client, theirs).status_code == 200

    def test_a_closed_account(self, client: TestClient, db: Session, opay: BankAccount):
        opay.closed_at = datetime.now(UTC)
        db.commit()
        response = _upload(client, _receipt())
        assert response.status_code == 422
        assert "Reopen it" in response.json()["detail"]

    def test_another_plans_account_stays_out_of_it(
        self, client: TestClient, db: Session, opay: BankAccount
    ):
        assert _upload(client, _receipt(), url=PLAN_URL_2).status_code in (403, 404)

    def test_one_that_cant_be_read(self, client: TestClient, opay: BankAccount):
        response = _upload(client, None)
        assert response.status_code == 422
        assert "couldn't read" in response.json()["detail"]


class TestAlreadyHere:
    def _found(self, client: TestClient, receipt: ParsedReceipt | None = None) -> str | None:
        found: str | None = _upload(client, receipt or _receipt()).json()["transaction_id"]
        return found

    @pytest.mark.parametrize("ref", [OPAY_REF, SESSION])
    def test_by_any_of_its_references(
        self, client: TestClient, db: Session, opay: BankAccount, ref: str
    ):
        # Whatever else is different.
        tx = _tx(db, opay, -7_000, PAID_AT - timedelta(days=9), external_ref=ref)
        assert self._found(client) == tx.id

    def test_an_alert_of_the_same_moment(self, client: TestClient, db: Session, opay: BankAccount):
        tx = _tx(
            db,
            opay,
            -7_500,
            PAID_AT + timedelta(minutes=2),
            narration="NIP/KITCHEN",
            external_ref="A1",
        )
        assert self._found(client) == tx.id
        db.refresh(tx)
        # The bank's own values stay.
        assert (tx.source, tx.narration, tx.external_ref) == ("bank_alert", "NIP/KITCHEN", "A1")

    def test_an_alert_without_a_reference_takes_it(
        self, client: TestClient, db: Session, opay: BankAccount
    ):
        tx = _tx(db, opay, -7_500, PAID_AT)
        assert self._found(client) == tx.id
        db.refresh(tx)
        assert tx.external_ref == OPAY_REF

    def test_one_added_by_hand_becomes_the_receipts(
        self, client: TestClient, db: Session, opay: BankAccount
    ):
        tx = _tx(
            db,
            opay,
            -7_500,
            PAID_AT - timedelta(hours=5),
            source=TransactionSource.manual,
            narration="Lunch",
            memo="with Ada",
        )
        assert self._found(client) == tx.id
        db.refresh(tx)
        assert (tx.source, tx.narration, tx.memo) == ("receipt", "Lunch", "with Ada")
        assert (tx.date, tx.external_ref) == (PAID_AT, OPAY_REF)

    @pytest.mark.parametrize(
        ("naira", "hours", "ref"),
        [
            (-7_400, 0, None),  # another amount
            (7_500, 0, None),  # the other way
            (-7_500, 5, None),  # an alert from another time of day
            (-7_500, 0, "260513010100200093620999"),  # another of OPay's references
        ],
    )
    def test_not_the_same_one(
        self,
        client: TestClient,
        db: Session,
        opay: BankAccount,
        naira: int,
        hours: int,
        ref: str | None,
    ):
        _tx(db, opay, naira, PAID_AT - timedelta(hours=hours), external_ref=ref)
        assert self._found(client) is None

    def test_one_of_several_is_for_review_to_ask(
        self, client: TestClient, db: Session, opay: BankAccount
    ):
        for hours in (1, 2):
            _tx(
                db,
                opay,
                -7_500,
                PAID_AT - timedelta(hours=hours),
                source=TransactionSource.manual,
                narration="",
            )
        draft = _upload(client, _receipt()).json()["draft"]
        saved = _save(client, draft)
        assert saved["possible_duplicate_of"] is not None

    def test_read_for_one_transaction_it_never_looks_for_another(
        self, client: TestClient, db: Session, opay: BankAccount
    ):
        tx = _tx(db, opay, -750, PAID_AT, external_ref=OPAY_REF)
        body = _upload(client, _receipt(), transaction_id=tx.id).json()
        assert body["transaction_id"] is None
        assert body["draft"]["amount"] == 7_500_000

    def test_read_for_one_transaction_it_keeps_to_its_account(
        self, client: TestClient, db: Session, opay: BankAccount
    ):
        access = _account(db, "access", "1230000567")
        to_self = _receipt(recipient=Party("KEMI ADE", "1230000567", "Access Bank"))
        arrived = _tx(db, access, 750, PAID_AT)
        draft = _upload(client, to_self, transaction_id=arrived.id).json()["draft"]
        assert (draft["account_id"], draft["type"]) == (access.id, "credit")

    def test_a_transaction_of_another_plan(self, client: TestClient, db: Session):
        assert _upload(client, _receipt(), transaction_id=str(uuid4())).status_code == 404


def _save(client: TestClient, draft: dict[str, Any], **changes: Any) -> dict[str, Any]:
    body = {k: draft[k] for k in ("account_id", "type", "amount", "date", "narration", "reference")}
    response = client.post(
        f"{PLAN_URL}/transactions/manual", json=body | {"from_receipt": True} | changes
    )
    assert response.status_code == 201, response.text
    saved: dict[str, Any] = response.json()
    return saved


class TestAfterSaving:
    @pytest.fixture
    def saved(self, client: TestClient, db: Session, opay: BankAccount) -> Transaction:
        food = make_category(db, make_group(db), name="Food")
        draft = _upload(client, _receipt()).json()["draft"]
        tx = db.get(Transaction, _save(client, draft, category_id=food)["id"])
        assert tx is not None
        return tx

    def test_it_says_where_it_came_from(self, saved: Transaction):
        assert (saved.source, saved.external_ref) == ("receipt", OPAY_REF)
        assert saved.amount == -7_500_000

    def test_its_description_can_still_change(self, client: TestClient, saved: Transaction):
        url = f"{PLAN_URL}/transactions/{saved.id}"
        response = client.patch(url, json={"narration": "Lunch with Ada"})
        assert response.json()["narration"] == "Lunch with Ada"

    def test_the_same_receipt_again(self, client: TestClient, saved: Transaction):
        assert _upload(client, _receipt()).json()["transaction_id"] == saved.id

    def test_a_reference_needs_a_receipt(self, client: TestClient, db: Session, opay: BankAccount):
        draft = _upload(client, _receipt()).json()["draft"]
        tx = db.get(Transaction, _save(client, draft, from_receipt=False)["id"])
        assert tx is not None
        assert (tx.source, tx.external_ref) == ("manual", None)

    def test_its_alert_takes_its_place(self, db: Session, opay: BankAccount, saved: Transaction):
        found, maybe = stand_in_for(
            db,
            opay,
            amount=-7_500_000,
            when=PAID_AT + timedelta(minutes=1),
            narration="NIP/MAMA PUT",
        )
        assert (found, maybe) == (saved, None)

    @pytest.mark.parametrize(
        ("ours", "theirs", "added"),
        [
            (OPAY_REF, OPAY_REF, 0),
            # The other bank's receipt, or the reference both share.
            (SESSION, OPAY_REF, 0),
            (OPAY_REF, "260513010100200093620999", 1),
        ],
    )
    def test_its_statement_row(
        self,
        db: Session,
        opay: BankAccount,
        saved: Transaction,
        ours: str,
        theirs: str,
        added: int,
    ):
        saved.external_ref = ours
        db.commit()
        row = ParsedTransaction(
            transaction_type="debit",
            amount_kobo=750_000,
            account_last4=None,
            balance_kobo=None,
            narration="Transfer to MAMA PUT KITCHEN",
            sender_email=None,
            transaction_ref=theirs,
            transaction_date=PAID_AT,
        )
        result = import_statement(db, opay, ParsedStatement([row]), TEST_USER_ID)
        assert (result.added + result.history, result.matched) == (added, 1 - added)
