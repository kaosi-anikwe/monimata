# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Plan settings: exporting a plan, a fresh start, and when its currency can
change."""

from __future__ import annotations

import csv
import io
import json
import uuid
from datetime import datetime, timedelta
from typing import Any

import pytest
from dateutil.relativedelta import relativedelta
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core import clock
from app.models.bank_account import BankAccount
from app.models.budget import BudgetMonth
from app.models.budget_change import BudgetChange
from app.models.category import Category
from app.models.nudge import Nudge
from app.models.plan import PlanMember
from app.models.transaction import STARTING_BALANCE, Transaction, TransactionSplit
from tests.conftest import (
    PLAN_URL,
    PLAN_URL_2,
    TEST_PLAN_ID,
    TEST_PLAN_ID_2,
    TEST_USER_ID,
    TEST_USER_ID_2,
    make_account,
    make_category,
    make_group,
    make_transaction,
    make_user,
)

BUDGET = f"{PLAN_URL}/budget"
EXPORT = f"{PLAN_URL}/export"
FRESH_START = f"{PLAN_URL}/fresh-start"


def _month(moment: datetime | None = None) -> str:
    return clock.month_of(moment or clock.now()).strftime("%Y-%m")


def _add_account(client: TestClient, name: str, balance: int, kind: str = "savings") -> str:
    """Added as the app does it, so its Start Date is now."""
    body: dict[str, Any] = {"name": name, "account_type": kind, "currency": "NGN"}
    if kind != "cash":
        body["institution"] = "Some Bank"
    resp = client.post(f"{PLAN_URL}/accounts", json={**body, "balance": balance})
    assert resp.status_code == 201, resp.text
    return resp.json()["id"]


def _by_hand(
    client: TestClient, account: str, amount: int, category: str | None, when: datetime
) -> None:
    resp = client.post(
        f"{PLAN_URL}/transactions/manual",
        json={
            "account_id": account,
            "type": "debit" if amount < 0 else "credit",
            "amount": amount,
            "category_id": category,
            "narration": "Lunch",
            "date": when.isoformat(),
        },
    )
    assert resp.status_code == 201, resp.text


def _balances(client: TestClient) -> dict[str, int]:
    return {a["id"]: a["balance"] for a in client.get(f"{PLAN_URL}/accounts").json()}


def _ready(client: TestClient) -> int:
    return client.get(f"{BUDGET}/tbb", params={"month": _month()}).json()["tbb"]


def _figures(client: TestClient, category: str) -> tuple[int, int, int]:
    """Assigned, Activity and Available this month."""
    resp = client.get(BUDGET, params={"month": _month()})
    assert resp.status_code == 200, resp.text
    for group in resp.json()["groups"]:
        for c in group["categories"]:
            if c["id"] == category:
                return c["assigned"], c["activity"], c["available"]
    raise AssertionError("not in the budget")


@pytest.fixture
def food(db: Session) -> str:
    make_user(db)
    return make_category(db, make_group(db, name="Everyday"), name="Food")


class TestCurrency:
    def test_it_can_change_until_there_are_transactions(
        self, client: TestClient, db: Session, food: str
    ):
        account = _add_account(client, "Empty", 0)
        assert client.get(PLAN_URL).json()["has_transactions"] is False

        assert client.patch(PLAN_URL, json={"currency": "GHS"}).status_code == 200
        db.expire_all()
        assert db.get(BankAccount, account).currency == "GHS"

        make_transaction(db, TEST_PLAN_ID, account)
        assert client.get(PLAN_URL).json()["has_transactions"] is True
        assert client.patch(PLAN_URL, json={"currency": "USD"}).status_code == 409
        # Saying the one it has, as saving a new name with it would, is fine.
        resp = client.patch(PLAN_URL, json={"currency": "GHS", "name": "Home"})
        assert (resp.status_code, resp.json()["name"]) == (200, "Home")


class TestExport:
    def _rows(self, client: TestClient, url: str = EXPORT) -> list[dict[str, str]]:
        resp = client.get(url)
        assert resp.status_code == 200
        assert resp.headers["content-type"].startswith("text/csv")
        return list(csv.DictReader(io.StringIO(resp.text)))

    def test_each_kind_of_transaction(self, client: TestClient, db: Session, food: str):
        rent = make_category(db, db.get(Category, food).group_id, name="Rent")
        kuda = make_account(db)
        cash = make_account(db, account_number="2222222222")
        db.get(BankAccount, kuda).alias = "Kuda"
        db.get(BankAccount, cash).alias = "Cash"
        day = clock.day_start(clock.today()) - timedelta(days=9)
        spent = make_transaction(
            db, TEST_PLAN_ID, kuda, amount=-1_500_500, category_id=food, narration="Suya", date=day
        )
        db.get(Transaction, spent).memo = "With Ada"
        make_transaction(
            db,
            TEST_PLAN_ID,
            kuda,
            amount=200_000_000,
            tx_type="credit",
            narration="Salary",
            date=day + timedelta(days=1),
        )
        split = make_transaction(
            db,
            TEST_PLAN_ID,
            kuda,
            amount=-5_000_000,
            narration="Market",
            date=day + timedelta(days=2),
        )
        db.get(Transaction, split).is_split = True
        db.add_all(
            [
                TransactionSplit(transaction_id=split, category_id=food, amount=2_000_000),
                TransactionSplit(transaction_id=split, category_id=rent, amount=3_000_000),
            ]
        )
        transfer = str(uuid.uuid4())
        for account, amount in ((kuda, -700_000), (cash, 700_000)):
            half = make_transaction(
                db,
                TEST_PLAN_ID,
                account,
                amount=amount,
                tx_type="debit" if amount < 0 else "credit",
                narration="Withdrawal",
                date=day + timedelta(days=3),
            )
            db.get(Transaction, half).transfer_id = transfer
        db.commit()

        rows = self._rows(client)

        first = rows[0]
        assert first == {
            "Date": clock.local_date(day).isoformat(),
            "Account": "Kuda",
            "Name": "Suya",
            "Description": "Suya",
            "Category group": "Everyday",
            "Category": "Food",
            "Transfer with": "",
            "Memo": "With Ada",
            "Amount": "-1500.50",
            "Currency": "NGN",
            "Counts in the plan": "Yes",
        }
        assert [(r["Name"], r["Category"], r["Amount"]) for r in rows[1:4]] == [
            ("Salary", "Ready to Assign", "200000.00"),
            ("Market", "Rent", "-3000.00"),
            ("Market", "Food", "-2000.00"),
        ]
        assert sorted((r["Account"], r["Transfer with"], r["Category"]) for r in rows[4:]) == [
            ("Cash", "Kuda", ""),
            ("Kuda", "Cash", ""),
        ]

    def test_words_from_others_are_never_formulas(self, client: TestClient, db: Session, food: str):
        account = make_account(db)
        make_transaction(db, TEST_PLAN_ID, account, narration='=HYPERLINK("http://x","Refund")')

        (row,) = self._rows(client)
        assert row["Description"] == '\'=HYPERLINK("http://x","Refund")'

    def test_history_is_in_it_and_other_plans_are_not(
        self, client: TestClient, db: Session, food: str
    ):
        account = make_account(db, start_date=clock.today())
        make_transaction(
            db, TEST_PLAN_ID, account, narration="Old", date=clock.now() - timedelta(days=40)
        )
        make_user(db, TEST_USER_ID_2)
        make_transaction(db, TEST_PLAN_ID_2, make_account(db, TEST_PLAN_ID_2))

        assert [(r["Name"], r["Counts in the plan"]) for r in self._rows(client)] == [("Old", "No")]
        assert client.get(f"{PLAN_URL_2}/export").status_code == 404

    def test_a_plan_with_nothing_in_it(self, client: TestClient, food: str):
        assert self._rows(client) == []

    def test_a_member_can_export_it(self, client: TestClient, db: Session, food: str):
        make_user(db, TEST_USER_ID_2)
        db.add(PlanMember(plan_id=TEST_PLAN_ID_2, user_id=TEST_USER_ID))
        db.commit()
        assert self._rows(client, f"{PLAN_URL_2}/export") == []


class TestFreshStart:
    def test_the_plan_begins_from_what_the_accounts_hold(
        self, client: TestClient, db: Session, food: str
    ):
        """Even an account and spending from the same day are in the balances."""
        bank = _add_account(client, "Bank", 500_000)
        cash = _add_account(client, "Cash", 40_000, "cash")
        _by_hand(client, bank, -30_000, food, clock.now())
        assert (
            client.patch(f"{BUDGET}/{food}", json={"month": _month(), "assigned": 100_000})
        ).status_code == 200
        assert _figures(client, food) == (100_000, -30_000, 70_000)
        before = _balances(client)
        assert before == {bank: 470_000, cash: 40_000}

        assert client.post(FRESH_START).status_code == 204

        db.expire_all()
        assert _balances(client) == before
        assert _ready(client) == 510_000
        assert _figures(client, food) == (0, 0, 0)
        assert db.query(BudgetMonth).count() == 0
        assert client.get(f"{PLAN_URL}/review/count").json()["count"] == 0

        # The plan goes on from here, the same day.
        _by_hand(client, bank, -10_000, food, clock.now())
        assert _figures(client, food) == (0, -10_000, -10_000)
        assert _balances(client)[bank] == 460_000

    def test_what_comes_late_from_before_is_history(
        self, client: TestClient, db: Session, food: str
    ):
        bank = _add_account(client, "Bank", 500_000)
        client.post(FRESH_START)

        _by_hand(client, bank, -10_000, food, clock.now() - timedelta(days=1))

        assert _balances(client)[bank] == 500_000
        assert _figures(client, food) == (0, 0, 0)

    def test_the_past_stays_in_reports(self, client: TestClient, db: Session, food: str):
        bank = make_account(db)
        make_transaction(db, TEST_PLAN_ID, bank, amount=-25_000, category_id=food)
        client.post(FRESH_START)

        spending = client.get(
            f"{PLAN_URL}/reports/spending", params={"by": "category", "months": 6}
        )
        assert spending.status_code == 200, spending.text
        assert spending.json()["months"][-1]["spent"] == 25_000

    def test_overdrawn_empty_and_closed_accounts(self, client: TestClient, db: Session, food: str):
        overdrawn = make_account(db)
        make_transaction(db, TEST_PLAN_ID, overdrawn, amount=-8_000, category_id=food)
        empty = make_account(db, account_number="2222222222")
        closed = make_account(db, account_number="3333333333")
        make_transaction(db, TEST_PLAN_ID, closed, amount=-5_000, category_id=food)
        make_transaction(db, TEST_PLAN_ID, closed, amount=5_000, tx_type="credit")
        db.get(BankAccount, closed).closed_at = clock.now()
        db.commit()

        client.post(FRESH_START)

        db.expire_all()
        assert _balances(client) == {overdrawn: -8_000, empty: 0, closed: 0}
        assert _ready(client) == -8_000
        assert _figures(client, food) == (0, 0, 0)
        starts = db.query(Transaction).filter(Transaction.narration == STARTING_BALANCE).all()
        assert [(t.account_id, t.amount, t.type) for t in starts] == [(overdrawn, -8_000, "debit")]
        assert not any(t.to_review for t in starts)

    def test_moves_from_before_cant_be_undone(self, client: TestClient, db: Session, food: str):
        _add_account(client, "Bank", 500_000)
        change = client.post(
            f"{BUDGET}/changes",
            json={
                "kind": "assign",
                "month": _month(),
                "moves": [{"to_category_id": food, "amount": 100_000}],
            },
        )
        assert change.status_code == 201, change.text

        client.post(FRESH_START)

        db.expire_all()
        assert db.query(BudgetChange).count() == 0
        undo = client.post(f"{BUDGET}/changes/{change.json()['id']}/undo")
        assert undo.status_code == 404

    def test_its_nudges_are_old_news(self, client: TestClient, db: Session, food: str):
        about = {
            "user_id": TEST_USER_ID,
            "plan_id": TEST_PLAN_ID,
            "category_id": food,
            "context": None,
        }
        db.add_all(
            [
                Nudge(trigger_type="nudge", message="Food don finish", **about),
                Nudge(trigger_type="bank_alert", message="An alert", **about),
            ]
        )
        db.commit()

        client.post(FRESH_START)

        assert client.get("/nudges/unread").json() == {"nudges": 0, "updates": 1}
        resp = client.get("/nudges", params={"kind": "nudge"})
        assert resp.status_code == 200, resp.text
        listed = resp.json()["nudges"]
        assert [n["message"] for n in listed] == ["Food don finish"]
        db.expire_all()
        told = {n.trigger_type: n.delivered_at for n in db.query(Nudge)}
        assert told["nudge"] is not None and told["bank_alert"] is None

    def test_net_worth_doesnt_notice(self, client: TestClient, db: Session, food: str):
        """Twice, with an account that started two months ago."""
        bank = make_account(db)
        account = db.get(BankAccount, bank)
        began = clock.day_start(clock.current_month() - relativedelta(months=2))
        account.starts_at = began
        make_transaction(
            db,
            TEST_PLAN_ID,
            bank,
            amount=90_000,
            tx_type="credit",
            narration=STARTING_BALANCE,
            date=began,
        )
        for months, amount in ((2, -10_000), (1, -20_000), (0, -5_000)):
            make_transaction(
                db,
                TEST_PLAN_ID,
                bank,
                amount=amount,
                category_id=food,
                date=began + relativedelta(months=2 - months),
            )

        def worth() -> list[tuple[int | None, int | None]]:
            db.expire_all()
            report = client.get(f"{PLAN_URL}/reports/net-worth").json()
            return [(m["total"], m["change"]) for m in report["months"]][-3:]

        before = worth()
        assert before == [(80_000, None), (60_000, -20_000), (55_000, -5_000)]
        for _ in range(2):
            assert client.post(FRESH_START).status_code == 204
            assert worth() == before
        assert db.get(BankAccount, bank).first_starts_at == began

        _by_hand(client, bank, -1_000, food, clock.now())
        assert worth()[-1] == (54_000, -6_000)

    def test_python_and_sql_agree_on_what_counts(self, client: TestClient, db: Session, food: str):
        bank = _add_account(client, "Bank", 500_000)
        _by_hand(client, bank, -30_000, food, clock.now())
        client.post(FRESH_START)
        _by_hand(client, bank, -10_000, food, clock.now())

        db.expire_all()
        rows = db.query(Transaction).all()
        assert len(rows) == 4
        assert sum(t.amount for t in rows if t.counts) == _balances(client)[bank] == 460_000

    def test_only_the_owner_can(self, client: TestClient, db: Session, food: str):
        make_user(db, TEST_USER_ID_2)
        db.add(PlanMember(plan_id=TEST_PLAN_ID_2, user_id=TEST_USER_ID))
        db.commit()
        assert client.post(f"{PLAN_URL_2}/fresh-start").status_code == 403


class TestOtherPhones:
    def _told(self, mock: Any) -> list[tuple[str, list[str]]]:
        return [
            (call.args[0], json.loads(call.args[1])["keys"]) for call in mock.publish.mock_calls
        ]

    def test_hear_of_a_new_name_and_a_deleted_plan(
        self, client: TestClient, db: Session, food: str, _mock_redis: Any
    ):
        make_user(db, TEST_USER_ID_2)
        db.add(PlanMember(plan_id=TEST_PLAN_ID, user_id=TEST_USER_ID_2))
        db.commit()
        everyone = [(f"user:{u}:events", ["plan"]) for u in (TEST_USER_ID, TEST_USER_ID_2)]

        client.patch(PLAN_URL, json={"name": "Home"})
        assert sorted(self._told(_mock_redis)) == sorted(everyone)

        _mock_redis.publish.reset_mock()
        assert client.delete(PLAN_URL).status_code == 204
        assert sorted(self._told(_mock_redis)) == sorted(everyone)
