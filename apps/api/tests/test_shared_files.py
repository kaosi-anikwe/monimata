# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Files shared from other apps: whose they are, what's added, and what the
user is told. Every name and number here is made up."""

from __future__ import annotations

import base64
import sys
from datetime import UTC, datetime, timedelta
from typing import Any
from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core import clock
from app.core.security import encrypt_pii
from app.models.bank_account import BankAccount
from app.models.nudge import Nudge
from app.models.push_device import PushDevice
from app.models.transaction import Transaction, TransactionSource
from app.models.user import User
from app.services import shared_files
from app.services.ingestion import ParsedReceipt, Party
from app.services.passes import ConfirmPass, UploadPass
from app.services.statements import OpenedStatement
from app.worker import tasks as worker
from tests.conftest import (
    TEST_PLAN_ID,
    TEST_PLAN_ID_2,
    TEST_USER_ID,
    TEST_USER_ID_2,
    make_user,
    subscribe,
)
from tests.test_receipts import OPAY_REF, PAID_AT, _account, _receipt, _tx

PICTURE = b"\xff\xd8\xff\xe0 picture"
PDF = b"%PDF-1.4 x"
NIGHT = {"language": "formal", "quiet_hours_start": "00:00", "quiet_hours_end": "23:59"}


@pytest.fixture
def user(db: Session) -> User:
    """Asleep, with every push turned off: what they shared is answered still."""
    make_user(db)
    user = db.get(User, TEST_USER_ID)
    assert user is not None
    user.nudge_settings = {**NIGHT, "updates_push": False, "transactions_push": False}
    db.add(PushDevice(token="phone", user_id=TEST_USER_ID, platform="android"))
    db.commit()
    return user


@pytest.fixture
def opay(db: Session, user: User) -> BankAccount:
    account = _account(db, "opay", "8010000567")
    account.alias = "OPay"
    db.commit()
    return account


class TestSending:
    @pytest.fixture
    def upload_pass(self, client: TestClient, user: User) -> str:
        body = client.post("/shared-files/pass").json()
        left = datetime.fromisoformat(body["until"]) - datetime.now(UTC)
        assert timedelta(days=89) < left < timedelta(days=91)
        sealed: str = body["upload_pass"]
        return sealed

    def _send(self, client: TestClient, upload_pass: str, content: bytes = PICTURE) -> int:
        headers = {"X-Upload-Pass": upload_pass}
        return client.post("/shared-files", content=content, headers=headers).status_code

    def test_the_pass_stands_in_for_a_sign_in(self, upload_pass: str, unauth_client: TestClient):
        task = sys.modules["app.worker.tasks"].read_shared_file
        assert self._send(unauth_client, upload_pass) == 202
        task.delay.assert_called_once_with(base64.b64encode(PICTURE).decode(), TEST_USER_ID)

    def test_nothing_else_does(self, upload_pass: str, unauth_client: TestClient):
        with patch.object(UploadPass, "GOOD_FOR", timedelta(seconds=-1)):
            old = UploadPass(TEST_USER_ID).seal()
        another = ConfirmPass(TEST_USER_ID, TEST_PLAN_ID, "tx", "category").seal()
        for bad in (old, another, "x", encrypt_pii(TEST_USER_ID)):
            assert self._send(unauth_client, bad) == 401
        assert unauth_client.post("/shared-files", content=PICTURE).status_code == 422
        assert unauth_client.post("/shared-files/pass").status_code == 401
        sys.modules["app.worker.tasks"].read_shared_file.delay.assert_not_called()

    def test_it_is_not_a_sign_in(self, upload_pass: str, unauth_client: TestClient):
        headers = {"Authorization": f"Bearer {upload_pass}"}
        assert unauth_client.get("/plans", headers=headers).status_code == 401

    def test_the_size_of_it(self, upload_pass: str, unauth_client: TestClient):
        assert self._send(unauth_client, upload_pass, b"") == 400
        assert self._send(unauth_client, upload_pass, b"x" * (5 * 1024 * 1024 + 1)) == 413


@pytest.fixture
def pushed() -> Any:
    """Every push Expo was sent."""
    messages: list[dict[str, Any]] = []

    def send(batch: list[dict[str, Any]]) -> list[str]:
        messages.extend(batch)
        return []

    with patch("app.services.push_service.send_push_notifications", side_effect=send):
        yield messages


def _share(
    db: Session,
    receipt: ParsedReceipt | None = None,
    *,
    content: bytes = PICTURE,
    statement: OpenedStatement | None = None,
    reads: Any = None,
) -> MagicMock:
    """Run the whole task, and what it starts to file a new transaction. Returns
    the task that reads a statement."""

    def file(*args: Any, **kwargs: Any) -> None:
        worker.categorize_transactions(*args, **kwargs)

    tasks = MagicMock()
    tasks.categorize_transactions.delay.side_effect = file
    with (
        patch.object(worker, "SessionLocal", return_value=db),
        patch.object(db, "close"),
        # The test's own data isn't committed, so a rollback would take it too.
        patch.object(db, "rollback"),
        patch.dict(sys.modules, {"app.worker.tasks": tasks}),
        patch.object(shared_files, "read_receipt", side_effect=reads, return_value=receipt),
        patch.object(shared_files, "open_statement", return_value=statement),
    ):
        worker.read_shared_file(base64.b64encode(content).decode(), TEST_USER_ID)
    reading: MagicMock = tasks.process_bank_statement.delay
    return reading


class TestReceipts:
    @pytest.mark.parametrize("content", [PICTURE, PDF])
    def test_it_is_added_and_the_push_says_so(
        self, db: Session, opay: BankAccount, pushed: list, content: bytes
    ):
        _share(db, _receipt(), content=content)
        [tx] = db.query(Transaction).all()
        assert (tx.account_id, tx.amount, tx.type) == (opay.id, -7_500_000, "debit")
        assert (tx.source, tx.external_ref, tx.date) == ("receipt", OPAY_REF, PAID_AT)
        assert (tx.created_by, tx.display_name) == (TEST_USER_ID, "Mama Put Kitchen")
        [push] = pushed
        assert push["title"] == "₦7,500.00 to Mama Put Kitchen"
        assert push["data"]["transaction_id"] == tx.id
        # One message says it, not two.
        assert db.query(Nudge).count() == 0

    def test_the_same_one_again(self, db: Session, opay: BankAccount, pushed: list):
        _share(db, _receipt())
        pushed.clear()
        _share(db, _receipt())
        [tx] = db.query(Transaction).all()
        [push] = pushed
        assert (push["title"], push["body"]) == (
            "Already in your plan",
            "The ₦7,500.00 on that receipt is already here.",
        )
        assert push["data"]["transaction_id"] == tx.id

    def test_between_the_users_accounts_is_a_transfer(
        self, db: Session, opay: BankAccount, pushed: list
    ):
        access = _account(db, "access", "1230000567")
        to_self = _receipt(recipient=Party("KEMI ADE", "1230000567", "Access Bank"))
        _share(db, to_self)
        halves = {str(tx.account_id): tx for tx in db.query(Transaction)}
        assert (halves[opay.id].amount, halves[access.id].amount) == (-7_500_000, 7_500_000)
        assert halves[opay.id].transfer_id == halves[access.id].transfer_id is not None
        assert len(pushed) == 1
        _share(db, to_self)
        assert db.query(Transaction).count() == 2
        assert pushed[1]["title"] == "Already in your plan"

    def test_one_that_may_be_an_alerts_is_asked_about(
        self, db: Session, opay: BankAccount, pushed: list
    ):
        # Two alerts it could be of, so neither is taken for it.
        for minutes in (1, 2):
            _tx(db, opay, -7_500, PAID_AT + timedelta(minutes=minutes))
        _share(db, _receipt())
        [tx] = db.query(Transaction).filter(Transaction.source == TransactionSource.receipt)
        assert tx.possible_duplicate_of is not None
        assert pushed[0]["data"]["screen"] == "review"

    def test_one_from_before_the_account_started(
        self, db: Session, opay: BankAccount, pushed: list
    ):
        opay.starts_at = clock.day_start((PAID_AT + timedelta(days=3)).date())
        db.commit()
        _share(db, _receipt())
        assert db.query(Transaction).one().counts is False
        assert pushed[0]["body"] == "From before OPay started, so your plan stays the same."


class TestWhichPlan:
    def test_any_they_are_in(self, db: Session, opay: BankAccount, pushed: list):
        from app.models.plan import PlanMember, PlanRole

        make_user(db, TEST_USER_ID_2)
        theirs = _account(db, "access", "1230000567")
        theirs.plan_id = TEST_PLAN_ID_2
        to_theirs = _receipt(
            sender=Party("X", "9990001111", "GTBank"),
            recipient=Party("KEMI ADE", "1230000567", "Access Bank"),
        )
        db.commit()
        # Not in that plan yet.
        _share(db, to_theirs)
        assert db.query(Transaction).count() == 0
        db.add(PlanMember(plan_id=TEST_PLAN_ID_2, user_id=TEST_USER_ID, role=PlanRole.member))
        db.commit()
        _share(db, to_theirs)
        assert db.query(Transaction).one().plan_id == TEST_PLAN_ID_2

    def test_none_once_their_access_ended(self, db: Session, opay: BankAccount, pushed: list):
        subscribe(db, TEST_USER_ID, days=-1)
        db.commit()
        _share(db, _receipt())
        assert db.query(Transaction).count() == 0
        assert pushed[0]["title"] == "Your subscription has ended"


class TestWhatWentWrong:
    def _only(self, db: Session, pushed: list) -> tuple[str, str, str]:
        assert db.query(Transaction).count() == 0
        [push] = pushed
        return push["title"], push["body"], push["data"]["screen"]

    def test_no_account_for_it(self, db: Session, opay: BankAccount, pushed: list):
        _share(db, _receipt(sender=Party("X", "802****999", "OPay")))
        assert self._only(db, pushed) == (
            "Account not in your plan",
            "That receipt is for another account. Add it, then share the receipt again.",
            "accounts",
        )

    def test_a_closed_account(self, db: Session, opay: BankAccount, pushed: list):
        opay.closed_at = datetime.now(UTC)
        db.commit()
        _share(db, _receipt())
        assert self._only(db, pushed) == (
            "That account is closed",
            "OPay is closed. Reopen it, then share the receipt again.",
            "accounts",
        )

    @pytest.mark.parametrize(
        ("content", "reads"),
        [
            (PICTURE, None),
            (PDF, None),
            (b"hello", AssertionError("only pictures and PDFs are read")),
            (PICTURE, RuntimeError("the reader failed")),
        ],
    )
    def test_one_that_cant_be_read(
        self, db: Session, opay: BankAccount, pushed: list, content: bytes, reads: Any
    ):
        _share(db, None, content=content, reads=reads)
        assert self._only(db, pushed)[0] == "Couldn't read that file"


class TestStatements:
    def _statement(self, number: str = "8010000567") -> OpenedStatement:
        return OpenedStatement("opay", number, "secret")

    def test_it_goes_to_its_account(self, db: Session, opay: BankAccount, pushed: list):
        reading = _share(db, content=PDF, statement=self._statement())
        reading.assert_called_once_with(
            base64.b64encode(PDF).decode(),
            "statement.pdf",
            "opay",
            opay.id,
            TEST_USER_ID,
            "secret",
            asked=True,
        )
        assert opay.statement_reading_at is not None
        # Its own Update follows, once it's read.
        assert pushed == []

    def test_no_account_for_it(self, db: Session, opay: BankAccount, pushed: list):
        reading = _share(db, content=PDF, statement=self._statement("8020000999"))
        reading.assert_not_called()
        assert pushed[0]["body"].startswith("That statement is for another account.")

    def test_a_closed_account(self, db: Session, opay: BankAccount, pushed: list):
        opay.closed_at = datetime.now(UTC)
        db.commit()
        _share(db, content=PDF, statement=self._statement()).assert_not_called()
        assert pushed[0]["body"] == "OPay is closed. Reopen it, then share the statement again."
