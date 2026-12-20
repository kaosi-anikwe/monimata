"""Tests for the budget router."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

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


class TestGetBudget:
    def test_empty_budget(self, client: TestClient, db: Session):
        make_user(db)
        resp = client.get(f"{PLAN_URL}/budget?month=2026-05")
        assert resp.status_code == 200
        data = resp.json()
        assert data["month"] == "2026-05"
        assert "tbb" in data
        assert data["groups"] == []

    def test_budget_with_categories(self, client: TestClient, db: Session):
        make_user(db)
        gid = make_group(db, name="Needs")
        cid = make_category(db, gid, name="Food")
        make_budget_month(db, TEST_PLAN_ID, cid, "2026-05", assigned=50000)
        make_transaction(
            db,
            TEST_PLAN_ID,
            make_account(db),
            amount=-20000,
            category_id=cid,
            date=datetime(2026, 5, 10, tzinfo=UTC),
        )

        resp = client.get(f"{PLAN_URL}/budget?month=2026-05")
        assert resp.status_code == 200
        data = resp.json()
        assert len(data["groups"]) == 1
        cats = data["groups"][0]["categories"]
        assert len(cats) == 1
        assert cats[0]["name"] == "Food"
        assert cats[0]["assigned"] == 50000
        assert cats[0]["activity"] == -20000
        assert cats[0]["available"] == 30000
        assert cats[0]["progress"] == {
            "spent": 20000,
            "available": 30000,
            "needed": 0,
            "overspent": 0,
        }
        assert data["groups"][0]["available"] == 30000

    def test_group_available_leaves_out_hidden_categories(self, client: TestClient, db: Session):
        make_user(db)
        gid = make_group(db, name="Wants")
        shown = make_category(db, gid, name="Fun")
        hidden = make_category(db, gid, name="Old hobby")
        make_budget_month(db, TEST_PLAN_ID, shown, "2026-05", assigned=40000)
        make_budget_month(db, TEST_PLAN_ID, hidden, "2026-05", assigned=15000)
        client.patch(f"{PLAN_URL}/categories/{hidden}", json={"is_hidden": True})

        group = client.get(f"{PLAN_URL}/budget?month=2026-05").json()["groups"][0]
        assert [c["is_hidden"] for c in group["categories"]] == [False, True]
        assert group["available"] == 40000


class TestSetAssignment:
    def test_set_assignment(self, client: TestClient, db: Session):
        make_user(db)
        gid = make_group(db)
        cid = make_category(db, gid, name="Food")

        resp = client.patch(
            f"{PLAN_URL}/budget/{cid}?month=2026-05",
            json={"assigned": 100000},
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["assigned"] == 100000

    def test_negative_assignment_rejected(self, client: TestClient, db: Session):
        make_user(db)
        gid = make_group(db)
        cid = make_category(db, gid)
        resp = client.patch(
            f"{PLAN_URL}/budget/{cid}?month=2026-05",
            json={"assigned": -100},
        )
        assert resp.status_code == 422

    def test_nonexistent_category(self, client: TestClient, db: Session):
        make_user(db)
        resp = client.patch(
            f"{PLAN_URL}/budget/{uuid.uuid4()}?month=2026-05",
            json={"assigned": 100},
        )
        assert resp.status_code == 404


class TestMoveMoney:
    def test_move_money(self, client: TestClient, db: Session):
        make_user(db)
        gid = make_group(db)
        cat1 = make_category(db, gid, name="Food")
        cat2 = make_category(db, gid, name="Transport")
        make_budget_month(db, TEST_PLAN_ID, cat1, "2026-05", assigned=50000)

        resp = client.post(
            f"{PLAN_URL}/budget/move",
            json={
                "from_category_id": cat1,
                "to_category_id": cat2,
                "amount": 20000,
                "month": "2026-05",
            },
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["amount"] == 20000

    def test_same_category_rejected(self, client: TestClient, db: Session):
        make_user(db)
        gid = make_group(db)
        cid = make_category(db, gid)
        resp = client.post(
            f"{PLAN_URL}/budget/move",
            json={
                "from_category_id": cid,
                "to_category_id": cid,
                "amount": 1000,
                "month": "2026-05",
            },
        )
        assert resp.status_code == 422

    def test_insufficient_funds_rejected(self, client: TestClient, db: Session):
        make_user(db)
        gid = make_group(db)
        cat1 = make_category(db, gid, name="Food")
        cat2 = make_category(db, gid, name="Transport")
        # cat1 has 0 available
        resp = client.post(
            f"{PLAN_URL}/budget/move",
            json={
                "from_category_id": cat1,
                "to_category_id": cat2,
                "amount": 50000,
                "month": "2026-05",
            },
        )
        assert resp.status_code == 422

    def test_nonexistent_category_rejected(self, client: TestClient, db: Session):
        make_user(db)
        gid = make_group(db)
        cid = make_category(db, gid)
        resp = client.post(
            f"{PLAN_URL}/budget/move",
            json={
                "from_category_id": cid,
                "to_category_id": str(uuid.uuid4()),
                "amount": 1000,
                "month": "2026-05",
            },
        )
        assert resp.status_code == 404

    def test_zero_amount_rejected(self, client: TestClient, db: Session):
        make_user(db)
        gid = make_group(db)
        cat1 = make_category(db, gid, name="A")
        cat2 = make_category(db, gid, name="B")
        resp = client.post(
            f"{PLAN_URL}/budget/move",
            json={
                "from_category_id": cat1,
                "to_category_id": cat2,
                "amount": 0,
                "month": "2026-05",
            },
        )
        assert resp.status_code == 422


class TestGetTBB:
    def test_get_tbb(self, client: TestClient, db: Session):
        make_user(db)
        resp = client.get(f"{PLAN_URL}/budget/tbb?month=2026-05")
        assert resp.status_code == 200
        data = resp.json()
        assert "tbb" in data
        assert data["month"] == "2026-05"


class TestListUnderfunded:
    def test_no_underfunded(self, client: TestClient, db: Session):
        make_user(db)
        resp = client.get(f"{PLAN_URL}/budget/underfunded?month=2026-05")
        assert resp.status_code == 200
        assert resp.json() == []


class TestAutoAssign:
    def test_underfunded_strategy_no_tbb(self, client: TestClient, db: Session):
        make_user(db)
        resp = client.post(f"{PLAN_URL}/budget/auto-assign?strategy=underfunded&month=2026-05")
        assert resp.status_code == 200
        data = resp.json()
        assert data["assignments_made"] == 0

    def test_assigned_last_month_strategy(self, client: TestClient, db: Session):
        make_user(db)
        gid = make_group(db)
        cid = make_category(db, gid, name="Food")
        make_budget_month(db, TEST_PLAN_ID, cid, "2026-04", assigned=30000)

        resp = client.post(
            f"{PLAN_URL}/budget/auto-assign?strategy=assigned_last_month&month=2026-05"
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["strategy"] == "assigned_last_month"
