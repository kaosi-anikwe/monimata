# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Statements: matching, what they settle, history, and what reconciling did."""

from __future__ import annotations

import sys
from datetime import UTC, date, datetime, timedelta
from typing import Any
from unittest.mock import patch
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.bank_account import BankAccount
from app.models.nudge import Nudge
from app.models.transaction import RECONCILIATION, Transaction, TransactionSource
from app.services import nudge_engine
from app.services.balances import balances, bank_word
from app.services.budget_engine import Ledger
from app.services.ingestion import ParsedStatement, ParsedTransaction
from app.services.ingestion.banks.firstbank.statement import _oldest_first
from app.services.ingestion.banks.opay.statement import _LAYOUT_A, _extract_page, _parse_row
from app.services.nudge_engine import evaluate_transaction_nudges
from app.services.statements import (
    ImportResult,
    OpenedStatement,
    already_on_statement,
    import_statement,
)

# The real module: conftest swaps in a mock while each test runs.
from app.worker import tasks as worker
from tests.conftest import (
    PLAN_URL,
    TEST_PLAN_ID,
    TEST_USER_ID,
    make_account,
    make_category,
    make_group,
    make_user,
    signed_by,
)

LAGOS = ZoneInfo("Africa/Lagos")


def _at(day: int, hour: int = 12, minute: int = 0) -> datetime:
    return datetime(2026, 5, day, hour, minute, tzinfo=LAGOS)


def _row(
    naira: int,
    when: datetime,
    ref: str | None = None,
    *,
    words: str = "",
    balance: int | None = None,
) -> ParsedTransaction:
    """A statement row; a negative amount is money out."""
    return ParsedTransaction(
        transaction_type="debit" if naira < 0 else "credit",
        amount_kobo=abs(naira) * 100,
        account_last4=None,
        balance_kobo=balance * 100 if balance is not None else None,
        narration=words or "Transfer",
        sender_email=None,
        transaction_ref=ref,
        transaction_date=when,
    )


def _statement(
    *rows: ParsedTransaction,
    closing: int | None = None,
    at: datetime | None = None,
    made: bool = False,
) -> ParsedStatement:
    """``made`` is a bank like FirstBank: days only, and no references."""
    return ParsedStatement(
        transactions=list(rows),
        closing_balance_kobo=closing * 100 if closing is not None else None,
        closing_at=at
        or max((r.transaction_date for r in rows if r.transaction_date), default=None),
        day_only=made,
        made_refs=made,
    )


@pytest.fixture
def account(db: Session) -> BankAccount:
    make_user(db)
    found = db.get(BankAccount, make_account(db, institution="OPay", bank_slug="opay"))
    assert found is not None
    return found


def _tx(db: Session, account: BankAccount, naira: int, when: datetime, **kw: Any) -> Transaction:
    kw.setdefault("source", TransactionSource.bank_alert)
    kw.setdefault("narration", "POS Transfer-RITA")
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


def _import(db: Session, account: BankAccount, statement: ParsedStatement) -> ImportResult:
    result = import_statement(db, account, statement, TEST_USER_ID)
    db.commit()
    return result


def _all(db: Session) -> list[Transaction]:
    return db.query(Transaction).order_by(Transaction.date, Transaction.created_at).all()


class TestMatching:
    def test_the_banks_reference_settles_what_the_alert_read(
        self, db: Session, account: BankAccount
    ):
        food = make_category(db, make_group(db))
        alert = _tx(db, account, -500, _at(10), external_ref="R1", category_id=food, memo="Lunch")
        result = _import(db, account, _statement(_row(-5000, _at(9), "R1", words="POS")))

        assert (result.added, result.matched, result.history) == (0, 1, 0)
        assert [t.id for t in _all(db)] == [alert.id]
        assert (alert.amount, alert.date) == (-5_000_000, _at(9))
        # What the user made of it stays, and so does where it came from.
        assert (alert.category_id, alert.memo) == (food, "Lunch")
        assert alert.narration == "POS Transfer-RITA"
        assert alert.source == TransactionSource.bank_alert
        assert alert.locked

    def test_without_a_reference_the_only_one_within_a_day_matches(
        self, db: Session, account: BankAccount
    ):
        mine = _tx(db, account, -700, _at(10, 15), source=TransactionSource.manual)
        result = _import(db, account, _statement(_row(-700, _at(11, 0), "made-1"), made=True))
        assert result.matched == 1
        # The bank gives the day; the time is the one already known.
        assert mine.date == _at(11, 15)

    def test_two_days_apart_is_two_transactions(self, db: Session, account: BankAccount):
        _tx(db, account, -700, _at(10), source=TransactionSource.manual)
        result = _import(db, account, _statement(_row(-700, _at(12), "made-1"), made=True))
        assert (result.added, result.matched) == (1, 0)

    def test_a_different_bank_reference_is_a_different_transaction(
        self, db: Session, account: BankAccount
    ):
        _tx(db, account, -700, _at(10), external_ref="R1")
        result = _import(db, account, _statement(_row(-700, _at(10), "R2")))
        assert (result.added, result.matched) == (1, 0)

    def test_as_many_rows_as_transactions_pair_up(self, db: Session, account: BankAccount):
        for hour in (9, 17):
            _tx(db, account, -100, _at(10, hour))
        result = _import(
            db,
            account,
            _statement(
                _row(-100, _at(10, 0), "made-1"), _row(-100, _at(10, 0), "made-2"), made=True
            ),
        )
        assert (result.added, result.matched) == (0, 2)
        assert all(t.possible_duplicate_of is None for t in _all(db))

    def test_one_that_could_be_several_is_added_for_review(
        self, client: TestClient, db: Session, account: BankAccount
    ):
        two = {_tx(db, account, -100, _at(10, hour)).id for hour in (9, 17)}
        result = _import(db, account, _statement(_row(-100, _at(10, 0), "made-1"), made=True))
        assert (result.added, result.matched) == (1, 0)
        added = db.get(Transaction, result.new_ids[0])
        assert added is not None and added.possible_duplicate_of in two
        body = client.get(f"{PLAN_URL}/transactions/{added.id}").json()
        assert body["possible_duplicate_of"] in two

    def test_the_same_statement_twice_changes_nothing(self, db: Session, account: BankAccount):
        statement = _statement(_row(-100, _at(10), "R1"), _row(900, _at(11), "R2"))
        _import(db, account, statement)
        again = _import(db, account, statement)
        assert (again.added, again.matched, len(_all(db))) == (0, 2, 2)

    def test_a_deleted_transaction_comes_back_with_the_next_statement(
        self, client: TestClient, db: Session, account: BankAccount
    ):
        tx_id = _tx(db, account, -100, _at(10), external_ref="R1").id
        assert client.delete(f"{PLAN_URL}/transactions/{tx_id}").status_code == 204
        assert _import(db, account, _statement(_row(-100, _at(10), "R1"))).added == 1


class TestLateAlerts:
    def _late(self, db: Session, account: BankAccount, when: datetime, ref: str | None) -> bool:
        return already_on_statement(db, account, amount=-100_000, when=when, ref=ref)

    def test_each_row_takes_one_alert(self, db: Session, account: BankAccount):
        _import(
            db,
            account,
            _statement(_row(-100, _at(10, 0), "made-1"), closing=0, at=_at(12), made=True),
        )
        assert self._late(db, account, _at(10, 14), None)
        assert not self._late(db, account, _at(10, 15), None)

    def test_one_the_user_added_by_hand_takes_its_alert(self, db: Session, account: BankAccount):
        _tx(db, account, -100, _at(10), source=TransactionSource.manual)
        _import(
            db,
            account,
            _statement(_row(-100, _at(10, 0), "made-1"), closing=0, at=_at(12), made=True),
        )
        assert self._late(db, account, _at(10, 14), "R1")

    def test_after_the_statement_ends_it_is_new(self, db: Session, account: BankAccount):
        _import(
            db,
            account,
            _statement(_row(-100, _at(10, 0), "made-1"), closing=0, at=_at(10, 23), made=True),
        )
        assert not self._late(db, account, _at(11, 14), None)

    def test_another_bank_reference_is_new(self, db: Session, account: BankAccount):
        _import(db, account, _statement(_row(-100, _at(10), "R1"), closing=0, at=_at(12)))
        assert not self._late(db, account, _at(10), "R2")


class TestCounting:
    def test_rows_count_from_when_the_account_started(self, client: TestClient, db: Session):
        make_user(db)
        account = db.get(BankAccount, make_account(db, start_date=date(2026, 5, 10)))
        assert account is not None
        food = make_category(db, make_group(db))
        result = _import(
            db,
            account,
            _statement(
                _row(-300, _at(9), "R1"), _row(-100, _at(11), "R2"), _row(900, _at(12), "R3")
            ),
        )
        assert (result.added, result.history) == (2, 1)
        for tx in _all(db):
            if tx.amount < 0:
                tx.category_id = food
        db.commit()

        ledger = Ledger.load(db, TEST_PLAN_ID)
        assert ledger.category(food, date(2026, 5, 1)).activity == -100_000
        assert ledger.ready_to_assign(date(2026, 5, 1)) == 900_000
        assert balances(db, [account.id]) == {account.id: 800_000}
        # A statement never moves the start.
        assert account.start_date == date(2026, 5, 10)

    def test_history_is_not_in_review(self, client: TestClient, db: Session):
        make_user(db)
        account = db.get(BankAccount, make_account(db, start_date=date(2026, 5, 10)))
        assert account is not None
        _import(db, account, _statement(_row(-300, _at(9), "R1")))
        assert client.get(f"{PLAN_URL}/review").json()["cards"] == []
        assert client.get(f"{PLAN_URL}/review/count").json() == {"count": 0}

    def test_the_closing_balance_is_the_banks_last_word(self, db: Session, account: BankAccount):
        _import(db, account, _statement(_row(900, _at(10), "R1"), closing=1000))
        word = bank_word(db, account)
        assert word is not None
        assert (word.source, word.balance, word.difference) == ("statement", 1_000_000, 100_000)
        # An older statement doesn't replace it.
        _import(db, account, _statement(_row(5, _at(2), "R0"), closing=7))
        assert account.statement_balance == 1_000_000


class TestAdjustments:
    def _reconciled(
        self, db: Session, account: BankAccount, naira: int, when: datetime
    ) -> Transaction:
        return _tx(
            db, account, naira, when, source=TransactionSource.system, narration=RECONCILIATION
        )

    def _left(self, db: Session) -> list[int]:
        rows = db.query(Transaction).filter(Transaction.narration == RECONCILIATION)
        return [t.amount for t in rows.order_by(Transaction.date)]

    def test_what_the_statement_brings_in_comes_out_of_it(self, db: Session, account: BankAccount):
        _tx(db, account, 1000, _at(1), external_ref="R0")
        self._reconciled(db, account, -300, _at(15))
        result = _import(db, account, _statement(_row(-300, _at(12), "R1")))
        assert result.adjusted
        assert self._left(db) == []
        assert balances(db, [account.id])[account.id] == 700_000

    def test_part_of_it_can_stay(self, db: Session, account: BankAccount):
        _tx(db, account, 1000, _at(1), external_ref="R0")
        self._reconciled(db, account, -300, _at(15))
        _import(db, account, _statement(_row(-100, _at(12), "R1")))
        assert self._left(db) == [-200_000]
        assert balances(db, [account.id])[account.id] == 700_000

    def test_rows_after_it_leave_it_alone(self, db: Session, account: BankAccount):
        self._reconciled(db, account, -300, _at(15))
        assert not _import(db, account, _statement(_row(-100, _at(20), "R1"))).adjusted
        assert self._left(db) == [-300_000]

    def test_the_closing_balance_settles_one_in_its_period(self, db: Session, account: BankAccount):
        _tx(db, account, 1000, _at(1), external_ref="R0")
        self._reconciled(db, account, -300, _at(15))
        # What the user said after the statement still holds.
        self._reconciled(db, account, 50, _at(28))
        _import(
            db,
            account,
            _statement(_row(1000, _at(1), "R0"), _row(-100, _at(20), "R1"), closing=880),
        )
        # 1,000 in, 100 out, so 20 out is all that's left to explain by the close.
        assert self._left(db) == [-20_000, -130_000]
        assert balances(db, [account.id])[account.id] == 750_000


class TestLocking:
    def test_only_what_the_bank_does_not_say_can_change(
        self, client: TestClient, db: Session, account: BankAccount
    ):
        tx_id = _import(db, account, _statement(_row(-100, _at(10), "R1"))).new_ids[0]
        food = make_category(db, make_group(db))
        url = f"{PLAN_URL}/transactions/{tx_id}"
        assert client.get(url).json()["locked"] is True
        for change in (
            {"amount": -5000},
            {"type": "credit"},
            {"date": _at(11).isoformat()},
            {"account_id": make_account(db)},
        ):
            assert client.patch(url, json=change).status_code == 409, change
        # Sending the same values back is no change.
        same = {"amount": -100_000, "type": "debit", "category_id": food, "memo": "Bread"}
        resp = client.patch(url, json=same)
        assert resp.status_code == 200, resp.text
        assert resp.json()["memo"] == "Bread"


PDF = {"file": ("statement.pdf", b"%PDF-1.4 x", "application/pdf")}


class TestUploading:
    def _upload(self, client: TestClient, account_id: str | None, number: str | None) -> Any:
        opened = OpenedStatement("opay", number, "") if number else None
        with (
            patch("app.routers.uploads.open_statement", return_value=opened),
        ):
            task = sys.modules["app.worker.tasks"].process_bank_statement
            resp = client.post(
                f"{PLAN_URL}/uploads/statement",
                files=PDF,
                data={"account_id": account_id} if account_id else {},
            )
        return resp, task

    def test_the_account_says_it_is_being_read(
        self, client: TestClient, db: Session, account: BankAccount
    ):
        resp, task = self._upload(client, account.id, "1234567890")
        assert resp.status_code == 202, resp.text
        task.delay.assert_called_once()
        [shown] = client.get(f"{PLAN_URL}/accounts").json()
        assert shown["statement_reading"] is True
        assert shown["reads_statements"] is True
        # One lost with its worker doesn't read for ever.
        account.statement_reading_at = datetime.now(UTC) - timedelta(minutes=11)
        db.commit()
        [shown] = client.get(f"{PLAN_URL}/accounts").json()
        assert shown["statement_reading"] is False

    def test_another_accounts_statement_is_refused(
        self, client: TestClient, db: Session, account: BankAccount
    ):
        resp, task = self._upload(client, account.id, "9999991234")
        assert resp.status_code == 409
        assert resp.json()["detail"] == "This statement is for ••1234, not this account."
        task.delay.assert_not_called()

    def test_one_that_will_not_open(self, client: TestClient, db: Session, account: BankAccount):
        resp, _ = self._upload(client, account.id, None)
        assert resp.status_code == 422
        assert "account ending 7890" in resp.json()["detail"]

    def test_a_closed_account_is_refused(
        self, client: TestClient, db: Session, account: BankAccount
    ):
        account.closed_at = datetime.now(UTC)
        db.commit()
        assert self._upload(client, account.id, "1234567890")[0].status_code == 409

    @pytest.mark.parametrize(("number", "status"), [("1234567890", 202), ("9999991234", 404)])
    def test_without_an_account_the_number_finds_it(
        self, client: TestClient, db: Session, account: BankAccount, number: str, status: int
    ):
        assert self._upload(client, None, number)[0].status_code == status


class TestReading:
    @staticmethod
    def _while_reading(account: BankAccount) -> Any:
        """The app looks for the Update once the account says it's been read."""
        create = nudge_engine.create_nudge

        def checked(*args: Any, **kwargs: Any) -> Nudge:
            assert account.statement_reading_at is not None
            return create(*args, **kwargs)

        return checked

    def _run(self, db: Session, account: BankAccount, outcome: Any) -> Nudge:
        account.statement_reading_at = datetime.now(UTC)
        db.commit()
        with (
            patch.object(worker, "SessionLocal", return_value=db),
            patch.object(worker, "categorize_transactions"),
            patch.object(db, "close"),
            # The test's own data isn't committed, so a rollback would take it too.
            patch.object(db, "rollback"),
            patch("app.services.ingestion.parse_statement", side_effect=[outcome]),
            patch.object(nudge_engine, "create_nudge", side_effect=self._while_reading(account)),
        ):
            worker.process_bank_statement("", "s.pdf", "opay", account.id, TEST_USER_ID, "")
        assert account.statement_reading_at is None
        [update] = db.query(Nudge).all()
        assert (update.context or {})["account_id"] == account.id
        return update

    def test_one_update_says_what_came_in(self, db: Session, account: BankAccount):
        _tx(db, account, -100, _at(10), external_ref="R1")
        update = self._run(
            db, account, _statement(_row(-100, _at(10), "R1"), _row(-50, _at(11), "R2"))
        )
        assert update.trigger_type == "statement_processed"
        assert update.message == "Your OPay statement don enter: 1 added, 1 already here."

    def test_one_that_can_not_be_read_says_so(self, db: Session, account: BankAccount):
        update = self._run(db, account, ValueError("bad file"))
        assert update.trigger_type == "statement_failed"


class TestNudges:
    @pytest.mark.parametrize(("source", "runs"), [("bank_alert", 1), ("statement", 0)])
    def test_statement_rows_send_none(
        self, db: Session, account: BankAccount, source: str, runs: int
    ):
        tx = _tx(
            db, account, -100, _at(10), source=TransactionSource(source), created_by=TEST_USER_ID
        )
        with patch("app.services.nudge_engine._run_dsl_nudges") as run:
            evaluate_transaction_nudges(db, tx)
        assert run.call_count == runs


class TestEmailed:
    SECRET = "test-webhook-secret"

    def _send(self, client: TestClient, subject: str, opened: OpenedStatement | None) -> dict:
        with (
            patch.object(settings, "BANK_ALERT_WEBHOOK_SECRET", self.SECRET),
            patch("app.services.webhook.open_statement", return_value=opened),
        ):
            resp = client.post(
                "/webhooks/bank-alerts",
                json={
                    "to": f"testuser-{TEST_USER_ID[:8]}@monimata.ng",
                    "from": "no-reply@opay-nigeria.com",
                    "authentication": signed_by("opay-nigeria.com"),
                    "subject": subject,
                    "body": "Dear customer, find your file attached.",
                    "attachments": [
                        {
                            "filename": "s.pdf",
                            "contentType": "application/pdf",
                            "mimeType": "application/pdf",
                            "content": "JVBERi0xLjQ=",
                        }
                    ],
                },
                headers={"X-MoniMata-Secret": self.SECRET},
            )
        assert resp.status_code == 200, resp.text
        return resp.json()

    def test_it_is_read_into_its_account(
        self, client: TestClient, db: Session, account: BankAccount
    ):
        opened = OpenedStatement("opay", "1234567890", "")
        assert self._send(client, "Your statement", opened) == {"status": "accepted"}
        db.refresh(account)
        assert account.statement_reading_at is not None

    def test_one_that_will_not_open_is_told(
        self, client: TestClient, db: Session, account: BankAccount
    ):
        assert self._send(client, "Your OPay Statement", None)["reason"] == "statement_not_read"
        assert [n.trigger_type for n in db.query(Nudge)] == ["statement_failed"]

    def test_other_attachments_are_not(self, client: TestClient, db: Session, account: BankAccount):
        self._send(client, "New terms", None)
        assert db.query(Nudge).filter(Nudge.trigger_type == "statement_failed").count() == 0


class TestParsers:
    def _word(self, text: str, x: float, top: float = 100.0) -> dict:
        return {"text": text, "x0": x, "x1": x + 10, "top": top}

    def test_opay_mobile_data_is_money_out(self):
        """The description's "Mobile" isn't the channel column's."""
        words = [
            *(self._word(t, 63 + 12 * i) for i, t in enumerate(["10", "May", "2026"])),
            self._word("09:00:00", 108),
            self._word("Mobile", 172),
            self._word("Data", 200),
            self._word("500.00", 290),
            self._word("--", 340),
            self._word("1,200.00", 372),
            self._word("Mobile", 421),
            self._word("2605101234", 470),
        ]
        [(_, cells, layout)] = _extract_page(words)
        assert layout is _LAYOUT_A
        row = _parse_row(cells, layout, None)
        assert row is not None
        assert (row.transaction_type, row.amount_kobo) == ("debit", 50_000)
        assert row.narration == "Mobile Data"

    def test_a_days_rows_keep_the_order_their_balances_show(self):
        first = _row(-100, _at(10, 0), "a", balance=900)
        second = _row(-200, _at(10, 0), "b", balance=700)
        third = _row(50, _at(11, 0), "c", balance=750)
        for printed in ([first, second, third], [third, second, first]):
            assert [t.transaction_ref for t in _oldest_first(printed)] == ["a", "b", "c"]
