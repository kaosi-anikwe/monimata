# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Transfers: marking, adding, undoing, and the bank reporting a half later."""

from __future__ import annotations

from datetime import date, datetime, timedelta

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core import clock
from app.models.bank_account import BankAccount
from app.models.transaction import Transaction
from app.services.budget_engine import Ledger
from app.services.statements import import_statement
from tests.conftest import (
    PLAN_URL,
    TEST_PLAN_ID,
    TEST_USER_ID,
    make_account,
    make_category,
    make_group,
    make_transaction,
    make_user,
)
from tests.test_alerts import _opay, _send
from tests.test_statements import _row, _statement

URL = f"{PLAN_URL}/transactions"
WHEN = clock.day_start(date(2026, 7, 10)) + timedelta(hours=12)


def _bank(db: Session, account: str, amount: int, when: datetime = WHEN, **kw) -> str:
    return make_transaction(
        db,
        TEST_PLAN_ID,
        account,
        amount=amount,
        tx_type="debit" if amount < 0 else "credit",
        date=when,
        source="bank_alert",
        **kw,
    )


def _rta(db: Session) -> int:
    db.expire_all()
    return Ledger.load(db, TEST_PLAN_ID).ready_to_assign(clock.current_month())


def _two(db: Session) -> tuple[str, str]:
    make_user(db)
    return make_account(db), make_account(db, institution="Other", account_number="0987654321")


class TestMarking:
    def test_links_the_matching_transaction(self, client: TestClient, db: Session):
        a, b = _two(db)
        food = make_category(db, make_group(db))
        out = _bank(db, a, -5000, category_id=food)
        into = _bank(db, b, 5000, WHEN + timedelta(days=1))
        body = client.post(f"{URL}/{out}/transfer", json={"account_id": b}).json()
        assert body["other_half"] == {"id": into, "account_id": b, "recorded_half": False}
        assert body["category_id"] is None
        assert db.query(Transaction).count() == 2
        assert _rta(db) == 0

    def test_asks_when_several_match(self, client: TestClient, db: Session):
        a, b = _two(db)
        out = _bank(db, a, -5000)
        near, far = _bank(db, b, 5000), _bank(db, b, 5000, WHEN + timedelta(days=1))
        found = client.get(f"{URL}/{out}/transfer/matches?account_id={b}").json()
        assert [t["id"] for t in found] == [near, far]
        assert client.post(f"{URL}/{out}/transfer", json={"account_id": b}).status_code == 409
        body = client.post(f"{URL}/{out}/transfer", json={"account_id": b, "match_id": far}).json()
        assert body["other_half"]["id"] == far

    def test_records_the_half_that_has_not_come(self, client: TestClient, db: Session):
        a, b = _two(db)
        out = _bank(db, a, -5000)
        _bank(db, b, 5000, WHEN + timedelta(days=3))  # too far apart
        body = client.post(f"{URL}/{out}/transfer", json={"account_id": b}).json()
        half = db.get(Transaction, body["other_half"]["id"])
        assert (half.amount, half.type, half.recorded_half) == (5000, "credit", True)

    def test_cash_gets_an_account_when_there_is_none(self, client: TestClient, db: Session):
        make_user(db)
        a = make_account(db)
        first, second = _bank(db, a, -5000), _bank(db, a, -2000)
        client.post(f"{URL}/{first}/transfer", json={})
        client.post(f"{URL}/{second}/transfer", json={})
        accounts = client.get(f"{PLAN_URL}/accounts").json()
        cash = [x for x in accounts if x["account_type"] == "cash"]
        assert [(x["name"], x["balance"]) for x in cash] == [("Cash", 7000)]

    def test_refuses_its_own_account_and_a_second_marking(self, client: TestClient, db: Session):
        a, b = _two(db)
        out = _bank(db, a, -5000)
        assert client.post(f"{URL}/{out}/transfer", json={"account_id": a}).status_code == 422
        client.post(f"{URL}/{out}/transfer", json={"account_id": b})
        assert client.post(f"{URL}/{out}/transfer", json={"account_id": b}).status_code == 409


class TestReadyToAssign:
    def test_a_half_from_before_an_account_started_is_not_counted_twice(
        self, client: TestClient, db: Session
    ):
        """The money left A after it started, and reached B before B did, so
        it's in both starting balances."""
        make_user(db)
        a = make_account(db)
        b = make_account(db, start_date=date(2026, 7, 11), account_number="0987654321")
        for account, balance, day in ((a, 20_000, 1), (b, 5000, 11)):
            make_transaction(
                db,
                TEST_PLAN_ID,
                account,
                amount=balance,
                tx_type="credit",
                narration="Starting balance",
                date=clock.day_start(date(2026, 7, day)),
            )
        out = _bank(db, a, -5000)
        client.post(f"{URL}/{out}/transfer", json={"account_id": b})
        held = sum(x["balance"] for x in client.get(f"{PLAN_URL}/accounts").json())
        assert held == 20_000
        assert _rta(db) == held


class TestAdding:
    def _add(self, client: TestClient, source: str, target: str | None, **over):
        return client.post(
            f"{URL}/transfers",
            json={
                "from_account_id": source,
                "to_account_id": target,
                "amount": 5000,
                "date": WHEN.isoformat(),
                **over,
            },
        )

    def test_records_both_halves(self, client: TestClient, db: Session):
        a, b = _two(db)
        body = self._add(client, a, b, memo="Savings").json()
        assert (body["account_id"], body["amount"], body["memo"]) == (a, -5000, "Savings")
        assert body["other_half"]["account_id"] == b
        assert client.delete(f"{URL}/{body['id']}").status_code == 204
        assert db.query(Transaction).count() == 0

    def test_uses_what_the_bank_already_reported(self, client: TestClient, db: Session):
        a, _ = _two(db)
        food = make_category(db, make_group(db))
        mine = _bank(db, a, -5000, category_id=food)  # the user's own choice
        theirs = _bank(db, a, -5000)
        body = self._add(client, a, None).json()
        assert body["id"] == theirs
        assert body["other_half"]["recorded_half"] is True
        assert db.get(Transaction, mine).transfer_id is None

    def test_refuses_the_same_account_twice(self, client: TestClient, db: Session):
        a, _ = _two(db)
        assert self._add(client, a, a).status_code == 422
        assert self._add(client, a, None, amount=0).status_code == 422


class TestUndoing:
    def test_unmarking_removes_only_the_recorded_half(self, client: TestClient, db: Session):
        a, b = _two(db)
        out = _bank(db, a, -5000)
        half = client.post(f"{URL}/{out}/transfer", json={"account_id": b}).json()["other_half"]
        # From the recorded half's own screen, the bank's is what's left.
        left = client.delete(f"{URL}/{half['id']}/transfer").json()
        assert (left["id"], left["transfer_id"], left["other_half"]) == (out, None, None)
        assert [t.id for t in db.query(Transaction)] == [out]

    def test_deleting_one_half_keeps_the_banks_other(self, client: TestClient, db: Session):
        a, b = _two(db)
        out, into = _bank(db, a, -5000), _bank(db, b, 5000)
        client.post(f"{URL}/{out}/transfer", json={"account_id": b})
        client.delete(f"{URL}/{out}")
        db.expire_all()
        assert db.get(Transaction, into).transfer_id is None


class TestEditing:
    def test_a_recorded_half_follows(self, client: TestClient, db: Session):
        a, b = _two(db)
        out = _bank(db, a, -5000)
        half = client.post(f"{URL}/{out}/transfer", json={"account_id": b}).json()["other_half"]
        client.patch(f"{URL}/{out}", json={"amount": 6000})
        db.expire_all()
        assert db.get(Transaction, half["id"]).amount == 6000
        for change in ({"type": "credit"}, {"account_id": b}):
            assert client.patch(f"{URL}/{out}", json=change).status_code == 422

    def test_the_banks_other_half_holds_the_amount(self, client: TestClient, db: Session):
        a, b = _two(db)
        out = _bank(db, a, -5000)
        _bank(db, b, 5000)
        client.post(f"{URL}/{out}/transfer", json={"account_id": b})
        assert client.patch(f"{URL}/{out}", json={"amount": 6000}).status_code == 422


def test_the_banks_alert_takes_a_recorded_halfs_place(client: TestClient, db: Session):
    make_user(db)
    opay = make_account(db, bank_slug="opay", account_number="8012345678")
    cash = make_account(db, institution="Cash", bank_slug="", account_number="")
    body = client.post(
        f"{URL}/transfers",
        json={
            "from_account_id": opay,
            "to_account_id": cash,
            "amount": 5_000_000,
            "date": clock.day_start(date(2026, 12, 20)).isoformat(),
        },
    ).json()
    result = _send(client, _opay("5,000.00", "1,000.00", "R1"))
    assert result["status"] == "ok"
    db.expire_all()
    half = db.get(Transaction, body["id"])
    assert (half.source, half.recorded_half) == ("bank_alert", False)
    assert half.transfer_id == body["transfer_id"]
    assert db.query(Transaction).filter(Transaction.account_id == opay).count() == 1
    # Now it's the bank's, so it stays when the Transfer is undone.
    assert client.delete(f"{URL}/{body['id']}/transfer").json()["id"] == body["id"]


def test_a_statement_takes_a_recorded_halfs_place(client: TestClient, db: Session):
    a, b = _two(db)
    body = client.post(
        f"{URL}/transfers",
        json={
            "from_account_id": a,
            "to_account_id": b,
            "amount": 5000,
            "date": WHEN.isoformat(),
        },
    ).json()
    import_statement(db, db.get(BankAccount, a), _statement(_row(-5, WHEN)), TEST_USER_ID)
    db.commit()
    half = db.get(Transaction, body["id"])
    assert (half.locked, half.recorded_half, half.source) == (True, False, "statement")
    assert half.transfer_id == body["transfer_id"]
