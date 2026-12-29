# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""The six ways to auto-assign a month, and what the app is told each would do."""

from __future__ import annotations

from datetime import UTC, date, datetime

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core import clock
from app.models.category import Category, CategoryGroup
from tests.conftest import (
    PLAN_URL,
    TEST_PLAN_ID,
    make_account,
    make_budget_month,
    make_category,
    make_group,
    make_transaction,
    make_user,
)

MONTH = "2026-05"
URL = f"{PLAN_URL}/budget/auto-assign"


@pytest.fixture(autouse=True)
def may(monkeypatch):
    monkeypatch.setattr(clock, "today", lambda: date(2026, 5, 10))


@pytest.fixture
def account(db: Session) -> str:
    make_user(db)
    return make_account(db)


def _money(db: Session, account: str, month: str, amount: int, cid: str | None = None) -> None:
    """Income when it's above zero, or spending in a category."""
    when = datetime.fromisoformat(f"{month}-02T12:00:00").replace(tzinfo=UTC)
    kind = "credit" if amount > 0 else "debit"
    make_transaction(
        db, TEST_PLAN_ID, account, amount=amount, tx_type=kind, category_id=cid, date=when
    )


def _give(db: Session, cid: str, month: str, amount: int) -> None:
    make_budget_month(db, TEST_PLAN_ID, cid, month, assigned=amount)


def _target(client: TestClient, cid: str, amount: int) -> None:
    body = {"frequency": "monthly", "behavior": "set_aside", "target_amount": amount}
    resp = client.put(f"{PLAN_URL}/categories/{cid}/target", json=body)
    assert resp.status_code in (200, 201), resp.text


def _options(client: TestClient, month: str = MONTH) -> dict[str, dict]:
    resp = client.get(f"{URL}?month={month}")
    assert resp.status_code == 200, resp.text
    return {option["strategy"]: option for option in resp.json()}


def _run(client: TestClient, strategy: str, month: str = MONTH) -> dict:
    resp = client.post(f"{URL}?strategy={strategy}&month={month}")
    assert resp.status_code == 200, resp.text
    return resp.json()


def _assigned(client: TestClient, cid: str, month: str = MONTH) -> int:
    groups = client.get(f"{PLAN_URL}/budget?month={month}").json()["groups"]
    return next(c["assigned"] for g in groups for c in g["categories"] if c["id"] == cid)


def _ready(client: TestClient) -> int:
    return client.get(f"{PLAN_URL}/budget?month={MONTH}").json()["tbb"]


class TestPreview:
    def test_every_way_does_what_it_said_and_undoes(self, client, db, account):
        group = make_group(db)
        food, rent, fun = (make_category(db, group, name=n) for n in ("Food", "Rent", "Fun"))
        _money(db, account, "2026-04", 500_000)
        _give(db, food, "2026-04", 40_000)
        _give(db, fun, "2026-04", 20_000)
        _money(db, account, "2026-04", -30_000, food)
        _give(db, fun, MONTH, 25_000)
        _target(client, rent, 90_000)
        _target(client, fun, 10_000)

        before = _options(client)
        assert list(before) == [
            "underfunded",
            "assigned_last_month",
            "spent_last_month",
            "avg_assigned",
            "avg_spent",
            "reduce_overfunding",
        ]
        ready = _ready(client)
        for strategy, said in before.items():
            done = _run(client, strategy)
            assert done["total_assigned"] == said["total_assigned"] != 0, strategy
            assert done["assignments_made"] == said["assignments_made"]
            assert _ready(client) == said["ready_to_assign"] == ready - said["total_assigned"]
            undone = client.post(f"{PLAN_URL}/budget/changes/{done['change_id']}/undo")
            assert undone.status_code == 200
        assert _options(client) == before

    def test_looking_changes_nothing(self, client, db, account):
        food = make_category(db, make_group(db))
        _give(db, food, "2026-04", 40_000)
        _options(client)
        assert _assigned(client, food) == 0

    def test_nothing_to_do(self, client, db, account):
        make_category(db, make_group(db))
        for option in _options(client).values():
            assert (option["total_assigned"], option["assignments_made"]) == (0, 0)
        assert _run(client, "avg_spent")["change_id"] is None


class TestLastMonth:
    def test_adds_up_to_it_and_never_takes_away(self, client, db, account):
        group = make_group(db)
        food, fun, savings = (make_category(db, group, name=n) for n in ("Food", "Fun", "Savings"))
        for cid, last, now in ((food, 40_000, 15_000), (fun, 10_000, 30_000), (savings, 0, 50_000)):
            _give(db, cid, "2026-04", last)
            _give(db, cid, MONTH, now)
        done = _run(client, "assigned_last_month")
        assert (done["total_assigned"], done["assignments_made"]) == (25_000, 1)
        assert [_assigned(client, c) for c in (food, fun, savings)] == [40_000, 30_000, 50_000]

    def test_spent_leaves_out_a_category_with_more_in_than_out(self, client, db, account):
        group = make_group(db)
        food, refunds = make_category(db, group, name="Food"), make_category(db, group, name="Back")
        _money(db, account, "2026-04", -30_000, food)
        _money(db, account, "2026-04", 5_000, refunds)
        assert _run(client, "spent_last_month")["assignments_made"] == 1
        assert (_assigned(client, food), _assigned(client, refunds)) == (30_000, 0)

    def test_it_can_take_ready_to_assign_below_zero(self, client, db, account):
        food = make_category(db, make_group(db))
        _money(db, account, "2026-04", 50_000)
        _give(db, food, "2026-04", 40_000)
        assert _options(client)["assigned_last_month"]["ready_to_assign"] == -30_000
        _run(client, "assigned_last_month")
        assert _ready(client) == -30_000


class TestAverages:
    def test_months_without_anything_count(self, client, db, account):
        group = make_group(db)
        yearly, food = make_category(db, group, name="Insurance"), make_category(db, group)
        _money(db, account, "2025-05", -120_000, yearly)
        _money(db, account, "2026-03", -30_000, food)
        _run(client, "avg_spent")
        assert _assigned(client, yearly) == 10_000
        # First used in March, so it's March and April.
        assert _assigned(client, food) == 15_000

    def test_only_the_last_twelve_months(self, client, db, account):
        food = make_category(db, make_group(db))
        _give(db, food, "2025-04", 900_000)
        _give(db, food, "2025-05", 24_000)
        _run(client, "avg_assigned")
        assert _assigned(client, food) == 2_000

    def test_a_month_that_isnt_over_doesnt_count(self, client, db, account):
        food = make_category(db, make_group(db))
        _give(db, food, "2026-04", 30_000)
        _give(db, food, MONTH, 6_000)
        _run(client, "avg_assigned", "2026-07")
        assert _assigned(client, food, "2026-07") == 30_000

    def test_rounds_up_to_the_kobo(self, client, db, account):
        food = make_category(db, make_group(db))
        for month in ("2026-02", "2026-03"):
            _money(db, account, month, -10_000, food)
        _run(client, "avg_spent")
        assert _assigned(client, food) == 6_670


class TestReduceOverfunding:
    def test_takes_back_only_what_the_month_doesnt_need(self, client, db, account):
        group = make_group(db)
        rent, food, fun = (make_category(db, group, name=n) for n in ("Rent", "Food", "Fun"))
        for cid, amount in ((rent, 130_000), (food, 80_000), (fun, 70_000)):
            _give(db, cid, MONTH, amount)
        _target(client, rent, 100_000)
        _target(client, food, 20_000)
        _money(db, account, MONTH, -50_000, food)

        done = _run(client, "reduce_overfunding")
        assert (done["total_assigned"], done["assignments_made"]) == (-60_000, 2)
        # What food has spent stays covered, and fun has no target to go by.
        assert [_assigned(client, c) for c in (rent, food, fun)] == [100_000, 50_000, 70_000]
        assert _options(client)["reduce_overfunding"]["assignments_made"] == 0

    def test_leaves_a_snoozed_category(self, client, db, account):
        rent = make_category(db, make_group(db))
        _give(db, rent, MONTH, 130_000)
        _target(client, rent, 100_000)
        resp = client.put(f"{PLAN_URL}/categories/{rent}/snooze?month={MONTH}")
        assert resp.status_code < 300, resp.text
        assert _options(client)["reduce_overfunding"]["total_assigned"] == 0


@pytest.mark.parametrize("model", [Category, CategoryGroup])
def test_hidden_categories_are_left_alone(client, db, account, model):
    group = make_group(db)
    food = make_category(db, group)
    _give(db, food, "2026-04", 40_000)
    _target(client, food, 10_000)
    row = db.get(model, food if model is Category else group)
    row.is_hidden = True
    db.commit()
    assert all(o["assignments_made"] == 0 for o in _options(client).values())
