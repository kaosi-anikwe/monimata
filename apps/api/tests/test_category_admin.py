# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Edit plan's API (7h): snoozes, overfunded, the summary, income, merging,
deleting groups and ordering everything at once."""

from __future__ import annotations

import json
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

MONTH = datetime.now(UTC).strftime("%Y-%m")


def _target(client: TestClient, cid: str, amount: int, frequency: str = "monthly"):
    resp = client.put(
        f"{PLAN_URL}/categories/{cid}/target",
        json={"frequency": frequency, "target_amount": amount},
    )
    assert resp.status_code == 200, resp.text


def _budget(client: TestClient) -> dict:
    return client.get(f"{PLAN_URL}/budget?month={MONTH}").json()


def _category(client: TestClient, cid: str) -> dict:
    for group in _budget(client)["groups"]:
        for cat in group["categories"]:
            if cat["id"] == cid:
                return cat
    raise AssertionError(cid)


class TestSnooze:
    def test_a_snoozed_target_asks_for_nothing(self, client: TestClient, db: Session):
        make_user(db)
        rent = make_category(db, make_group(db), name="Rent")
        _target(client, rent, 100_000)
        assert _category(client, rent)["required_this_month"] == 100_000

        url = f"{PLAN_URL}/categories/{rent}/snooze?month={MONTH}"
        assert client.put(url).status_code == 204
        assert client.put(url).status_code == 204  # twice is fine
        cat = _category(client, rent)
        assert cat["snoozed"] is True
        assert cat["required_this_month"] == 0
        assert client.get(f"{PLAN_URL}/budget/underfunded?month={MONTH}").json() == []
        assert _budget(client)["targets_this_month"] == 0

        assert client.delete(url).status_code == 204
        assert _category(client, rent)["snoozed"] is False

    def test_only_a_target_can_be_snoozed(self, client: TestClient, db: Session):
        make_user(db)
        food = make_category(db, make_group(db), name="Food")
        resp = client.put(f"{PLAN_URL}/categories/{food}/snooze?month={MONTH}")
        assert resp.status_code == 409


class TestSummary:
    def test_overfunded_and_the_edit_plan_figures(self, client: TestClient, db: Session):
        make_user(db)
        gid = make_group(db)
        rent = make_category(db, gid, name="Rent")
        gym = make_category(db, gid, name="Gym")
        insurance = make_category(db, gid, name="Insurance")
        _target(client, rent, 100_000)
        _target(client, gym, 24_000, "yearly")
        _target(client, insurance, 5_000)
        make_budget_month(db, TEST_PLAN_ID, rent, MONTH, assigned=120_000)

        assert _category(client, rent)["overfunded"] is True
        assert _category(client, insurance)["overfunded"] is False
        assert _category(client, gym)["cost_per_month"] == 2_000
        body = _budget(client)
        # Monthly targets in full, a yearly one by twelve.
        assert body["cost_to_be_me"] == 100_000 + 2_000 + 5_000
        assert body["targets_this_month"] >= 105_000

    def test_hidden_categories_dont_count(self, client: TestClient, db: Session):
        make_user(db)
        rent = make_category(db, make_group(db), name="Rent")
        _target(client, rent, 100_000)
        client.patch(f"{PLAN_URL}/categories/{rent}", json={"is_hidden": True})
        assert _budget(client)["cost_to_be_me"] == 0


class TestIncome:
    def test_sources_replace_and_total(self, client: TestClient, db: Session):
        make_user(db)
        assert client.get(f"{PLAN_URL}/income").json() == {"sources": [], "total": 0}
        resp = client.put(
            f"{PLAN_URL}/income",
            json={
                "sources": [
                    {"name": " Salary ", "amount": 600_000_000},
                    {"name": "Side gig", "amount": 50_000_000},
                ]
            },
        )
        assert resp.status_code == 200
        body = resp.json()
        assert [s["name"] for s in body["sources"]] == ["Salary", "Side gig"]
        assert body["total"] == 650_000_000

        body = client.put(
            f"{PLAN_URL}/income", json={"sources": [{"name": "Salary", "amount": 1}]}
        ).json()
        assert body["total"] == 1 and len(body["sources"]) == 1

    def test_what_it_leaves_over_after_cost_to_be_me(self, client: TestClient, db: Session):
        make_user(db)
        rent = make_category(db, make_group(db), name="Rent")
        _target(client, rent, 100_000)
        assert _budget(client)["income_left_over"] is None

        def left_over(*amounts: int) -> int | None:
            sources = [{"name": "Work", "amount": amount} for amount in amounts]
            client.put(f"{PLAN_URL}/income", json={"sources": sources})
            return _budget(client)["income_left_over"]

        assert left_over(150_000, 10_000) == 60_000
        assert left_over(100_000) == 0
        assert left_over(70_000) == -30_000
        # A snoozed target still costs what it does.
        client.put(f"{PLAN_URL}/categories/{rent}/snooze?month={MONTH}")
        assert left_over(70_000) == -30_000
        assert left_over() is None

    def test_amounts_and_names_are_checked(self, client: TestClient, db: Session):
        make_user(db)
        for source in ({"name": "", "amount": 1}, {"name": "Salary", "amount": -1}):
            resp = client.put(f"{PLAN_URL}/income", json={"sources": [source]})
            assert resp.status_code == 422


class TestDeleteCategory:
    def test_one_without_history_just_goes(self, client: TestClient, db: Session):
        make_user(db)
        food = make_category(db, make_group(db), name="Food")
        make_budget_month(db, TEST_PLAN_ID, food, MONTH, assigned=0)
        assert client.delete(f"{PLAN_URL}/categories/{food}").status_code == 204

    def test_one_with_money_needs_a_category_to_merge_into(self, client: TestClient, db: Session):
        make_user(db)
        gid = make_group(db)
        food = make_category(db, gid, name="Food")
        make_budget_month(db, TEST_PLAN_ID, food, MONTH, assigned=10_000)
        resp = client.delete(f"{PLAN_URL}/categories/{food}")
        assert resp.status_code == 409
        resp = client.delete(f"{PLAN_URL}/categories/{food}?merge_into={food}")
        assert resp.status_code == 422

    def test_merging_keeps_every_figure(self, client: TestClient, db: Session):
        make_user(db)
        gid = make_group(db)
        food = make_category(db, gid, name="Food")
        groceries = make_category(db, gid, name="Groceries")
        account = make_account(db)
        make_budget_month(db, TEST_PLAN_ID, food, MONTH, assigned=10_000)
        make_budget_month(db, TEST_PLAN_ID, groceries, MONTH, assigned=5_000)
        make_transaction(db, TEST_PLAN_ID, account, amount=-3_000, category_id=food)
        client.post(
            f"{PLAN_URL}/budget/changes",
            json={
                "kind": "move",
                "month": MONTH,
                "moves": [{"from_category_id": food, "to_category_id": groceries, "amount": 1}],
            },
        )
        tbb = _budget(client)["tbb"]

        resp = client.delete(f"{PLAN_URL}/categories/{food}?merge_into={groceries}")
        assert resp.status_code == 204
        merged = _category(client, groceries)
        assert merged["assigned"] == 15_000
        assert merged["activity"] == -3_000
        assert merged["available"] == 12_000
        assert _budget(client)["tbb"] == tbb
        # The move between them is history within one category now: gone.
        moves = client.get(f"{PLAN_URL}/budget/moves").json()["moves"]
        assert moves == []


class TestDeleteGroup:
    def test_its_categories_move_first(self, client: TestClient, db: Session):
        make_user(db)
        bills = make_group(db, name="Bills")
        other = make_group(db, name="Other", sort_order=1)
        make_category(db, other, name="Gifts")
        rent = make_category(db, bills, name="Rent")
        assert client.delete(f"{PLAN_URL}/category-groups/{bills}").status_code == 409
        resp = client.delete(f"{PLAN_URL}/category-groups/{bills}?move_to={other}")
        assert resp.status_code == 204
        groups = _budget(client)["groups"]
        assert [g["name"] for g in groups] == ["Other"]
        assert [c["name"] for c in groups[0]["categories"]] == ["Gifts", "Rent"]
        assert _category(client, rent)["name"] == "Rent"

    def test_an_empty_group_just_goes(self, client: TestClient, db: Session):
        make_user(db)
        empty = make_group(db)
        assert client.delete(f"{PLAN_URL}/category-groups/{empty}").status_code == 204


class TestOrder:
    def test_orders_everything_and_moves_across_groups(self, client: TestClient, db: Session):
        make_user(db)
        bills = make_group(db, name="Bills")
        fun = make_group(db, name="Fun", sort_order=1)
        rent = make_category(db, bills, name="Rent")
        power = make_category(db, bills, name="Power", sort_order=1)
        films = make_category(db, fun, name="Films")
        layout = {
            "groups": [
                {"id": fun, "category_ids": [power, films]},
                {"id": bills, "category_ids": [rent]},
            ]
        }
        assert client.put(f"{PLAN_URL}/categories/order", json=layout).status_code == 204
        groups = _budget(client)["groups"]
        assert [(g["name"], [c["name"] for c in g["categories"]]) for g in groups] == [
            ("Fun", ["Power", "Films"]),
            ("Bills", ["Rent"]),
        ]

    def test_every_group_and_category_once(self, client: TestClient, db: Session):
        make_user(db)
        bills = make_group(db, name="Bills")
        rent = make_category(db, bills, name="Rent")
        make_category(db, bills, name="Power")
        layout = {"groups": [{"id": bills, "category_ids": [rent, rent]}]}
        assert client.put(f"{PLAN_URL}/categories/order", json=layout).status_code == 422


class TestNames:
    def test_names_are_trimmed_and_not_blank(self, client: TestClient, db: Session):
        make_user(db)
        gid = make_group(db)
        resp = client.post(f"{PLAN_URL}/categories", json={"group_id": gid, "name": "  "})
        assert resp.status_code == 422
        resp = client.post(f"{PLAN_URL}/categories", json={"group_id": gid, "name": " Food "})
        assert resp.json()["name"] == "Food"


def test_members_hear_of_a_category_made_changed_or_deleted(
    client: TestClient, db: Session, _mock_redis
):
    """Review as well as the Plan: a new kind can change what's predicted."""
    make_user(db)
    group = make_group(db)
    url = f"{PLAN_URL}/categories"

    def heard() -> list[str]:
        keys = json.loads(_mock_redis.publish.call_args.args[1])["keys"]
        _mock_redis.publish.reset_mock()
        return keys

    made = client.post(url, json={"group_id": group, "name": "Eating out"})
    assert made.status_code == 201
    assert heard() == ["transactions", "budget"]
    one = f"{url}/{made.json()['id']}"
    assert client.patch(one, json={"name": "Chop money"}).status_code == 200
    assert heard() == ["transactions", "budget"]
    assert client.delete(one).status_code == 204
    assert heard() == ["transactions", "budget"]
