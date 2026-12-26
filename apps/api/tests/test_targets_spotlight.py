# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Targets and Spotlight's API (7i): a target's reason, by-date targets,
Everyday Spendings and each member's Top Priorities."""

from __future__ import annotations

import uuid
from datetime import UTC, date, datetime

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from tests.conftest import (
    PLAN_URL,
    TEST_PLAN_ID,
    make_account,
    make_category,
    make_group,
    make_transaction,
    make_user,
)

MONTH = datetime.now(UTC).strftime("%Y-%m")


def _budget(client: TestClient) -> dict:
    return client.get(f"{PLAN_URL}/budget?month={MONTH}").json()


class TestTarget:
    def test_keeps_a_trimmed_reason(self, client: TestClient, db: Session):
        make_user(db)
        car = make_category(db, make_group(db), name="Car loan")
        url = f"{PLAN_URL}/categories/{car}/target"
        body = {"frequency": "monthly", "target_amount": 10_000, "reason": "  Car loan "}
        assert client.put(url, json=body).json()["reason"] == "Car loan"
        assert client.get(url).json()["reason"] == "Car loan"

        body["reason"] = "   "
        assert client.put(url, json=body).json()["reason"] is None

        body["reason"] = "x" * 61
        assert client.put(url, json=body).status_code == 422

    def test_a_target_by_a_date_needs_its_date(self, client: TestClient, db: Session):
        make_user(db)
        trip = make_category(db, make_group(db), name="Trip")
        url = f"{PLAN_URL}/categories/{trip}/target"
        body: dict = {"frequency": "custom", "behavior": "refill", "target_amount": 12_000}
        assert client.put(url, json=body).status_code == 422

        today = date.today()
        body["target_date"] = date(today.year + 1, today.month, 1).isoformat()
        assert client.put(url, json=body).status_code == 200


class TestNeededThisMonth:
    def test_what_shown_targets_still_need(self, client: TestClient, db: Session):
        from app.models.category import Category

        make_user(db)
        gid = make_group(db)
        rent = make_category(db, gid, name="Rent")
        power = make_category(db, gid, name="Power")
        old = make_category(db, gid, name="Old")
        for cid, amount in ((rent, 100_000), (power, 20_000), (old, 5_000)):
            client.put(
                f"{PLAN_URL}/categories/{cid}/target",
                json={"frequency": "monthly", "target_amount": amount},
            )
        db.get(Category, old).is_hidden = True  # type: ignore[union-attr]
        db.commit()
        client.patch(f"{PLAN_URL}/budget/{rent}?month={MONTH}", json={"assigned": 40_000})
        assert _budget(client)["needed_this_month"] == 60_000 + 20_000


class TestEverydaySpending:
    def test_the_most_spent_categories_that_are_shown(self, client: TestClient, db: Session):
        make_user(db)
        gid = make_group(db)
        account = make_account(db)
        spent = {}
        for i, amount in enumerate([1_000, 7_000, 3_000, 9_000, 5_000, 2_000]):
            cid = make_category(db, gid, name=f"Spend {i}")
            make_transaction(db, TEST_PLAN_ID, account, amount=-amount, category_id=cid)
            spent[amount] = cid
        from app.models.category import Category

        hidden = make_category(db, gid, name="Hidden")
        db.get(Category, hidden).is_hidden = True  # type: ignore[union-attr]
        db.commit()
        make_transaction(db, TEST_PLAN_ID, account, amount=-50_000, category_id=hidden)
        make_category(db, gid, name="Untouched")

        everyday = _budget(client)["everyday"]
        assert everyday["category_ids"] == [spent[a] for a in (9_000, 7_000, 5_000, 3_000, 2_000)]
        assert everyday["available"] == -(9_000 + 7_000 + 5_000 + 3_000 + 2_000)

    def test_nothing_spent_is_empty(self, client: TestClient, db: Session):
        make_user(db)
        make_category(db, make_group(db))
        assert _budget(client)["everyday"] == {"category_ids": [], "available": 0}


class TestTopPriorities:
    URL = f"{PLAN_URL}/top-priorities"

    def test_replaced_and_listed_in_plan_order(self, client: TestClient, db: Session):
        make_user(db)
        bills = make_group(db, name="Bills", sort_order=0)
        everyday = make_group(db, name="Everyday", sort_order=1)
        food = make_category(db, everyday, name="Food", sort_order=0)
        rent = make_category(db, bills, name="Rent", sort_order=0)
        power = make_category(db, bills, name="Power", sort_order=1)

        assert client.get(self.URL).json() == {"category_ids": []}
        resp = client.put(self.URL, json={"category_ids": [food, power, rent]})
        assert resp.json() == {"category_ids": [rent, power, food]}

        resp = client.put(self.URL, json={"category_ids": [food]})
        assert client.get(self.URL).json() == {"category_ids": [food]}

    def test_only_this_plans_categories(self, client: TestClient, db: Session):
        make_user(db)
        resp = client.put(self.URL, json={"category_ids": [str(uuid.uuid4())]})
        assert resp.status_code == 422

    def test_each_member_keeps_their_own(self, client: TestClient, db: Session):
        from app.models.top_priority import TopPriority

        make_user(db)
        partner = str(uuid.uuid4())
        make_user(db, partner)
        rent = make_category(db, make_group(db), name="Rent")
        db.add(TopPriority(plan_id=TEST_PLAN_ID, user_id=partner, category_id=rent))
        db.commit()

        assert client.get(self.URL).json() == {"category_ids": []}
        client.put(self.URL, json={"category_ids": []})
        assert db.query(TopPriority).filter(TopPriority.user_id == partner).count() == 1


class TestMovesCount:
    def test_counts_this_months_moves_not_undone(self, client: TestClient, db: Session):
        make_user(db)
        gid = make_group(db)
        rent = make_category(db, gid, name="Rent")
        food = make_category(db, gid, name="Food")
        changes = f"{PLAN_URL}/budget/changes"
        assign = {
            "kind": "assign",
            "month": MONTH,
            "moves": [{"to_category_id": rent, "amount": 5_000}],
        }
        assert client.post(changes, json=assign).status_code == 201
        move = {
            "kind": "move",
            "month": MONTH,
            "moves": [{"from_category_id": rent, "to_category_id": food, "amount": 1_000}],
        }
        undone = client.post(changes, json=move).json()
        client.post(changes, json=move)
        client.post(f"{changes}/{undone['id']}/undo")

        counts = {c["name"]: c["moves"] for g in _budget(client)["groups"] for c in g["categories"]}
        assert counts == {"Rent": 2, "Food": 1}
