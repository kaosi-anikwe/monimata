# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Changes to Assigned: assign, move and cover as one change each, the
history of moves, and undo and redo."""

from __future__ import annotations

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from tests.conftest import (
    PLAN_URL,
    TEST_PLAN_ID,
    make_budget_month,
    make_category,
    make_group,
    make_user,
)

MONTH = "2026-05"


def _cats(db: Session) -> tuple[str, str, str]:
    make_user(db)
    gid = make_group(db)
    return (
        make_category(db, gid, name="Food"),
        make_category(db, gid, name="Rent"),
        make_category(db, gid, name="Eating out"),
    )


def _change(client: TestClient, kind: str, *moves: tuple[str | None, str | None, int]):
    body = {
        "kind": kind,
        "month": MONTH,
        "moves": [{"from_category_id": f, "to_category_id": t, "amount": a} for f, t, a in moves],
    }
    return client.post(f"{PLAN_URL}/budget/changes", json=body)


def _assigned(client: TestClient, cid: str) -> int:
    body = client.get(f"{PLAN_URL}/budget?month={MONTH}").json()
    return next(c for g in body["groups"] for c in g["categories"] if c["id"] == cid)["assigned"]


def _moves(client: TestClient, **params) -> list[dict]:
    return client.get(f"{PLAN_URL}/budget/moves", params=params).json()["moves"]


class TestChanges:
    def test_assign_may_overdraw_ready_to_assign(self, client: TestClient, db: Session):
        food, _, _ = _cats(db)
        resp = _change(client, "assign", (None, food, 50_000))
        assert resp.status_code == 201
        assert _assigned(client, food) == 50_000
        assert client.get(f"{PLAN_URL}/budget/tbb?month={MONTH}").json()["tbb"] < 0

    def test_a_move_is_capped_by_the_sources_available(self, client: TestClient, db: Session):
        food, rent, _ = _cats(db)
        make_budget_month(db, TEST_PLAN_ID, food, MONTH, assigned=10_000)
        assert _change(client, "move", (food, rent, 10_001)).status_code == 422
        assert _change(client, "move", (food, rent, 10_000)).status_code == 201
        assert (_assigned(client, food), _assigned(client, rent)) == (0, 10_000)

    def test_cover_from_two_sources_is_one_change(self, client: TestClient, db: Session):
        food, rent, out = _cats(db)
        make_budget_month(db, TEST_PLAN_ID, food, MONTH, assigned=3_000)
        resp = _change(client, "cover", (food, out, 3_000), (None, out, 1_200))
        assert resp.status_code == 201
        assert len(resp.json()["moves"]) == 2
        assert _assigned(client, out) == 4_200

    def test_cover_goes_to_one_category(self, client: TestClient, db: Session):
        food, rent, out = _cats(db)
        assert _change(client, "cover", (None, out, 1), (None, rent, 1)).status_code == 422

    def test_kinds_are_checked(self, client: TestClient, db: Session):
        food, rent, _ = _cats(db)
        make_budget_month(db, TEST_PLAN_ID, food, MONTH, assigned=5_000)
        assert _change(client, "assign", (food, rent, 1)).status_code == 422
        assert _change(client, "move", (None, rent, 1)).status_code == 422

    def test_setting_an_amount_records_the_difference(self, client: TestClient, db: Session):
        food, _, _ = _cats(db)
        make_budget_month(db, TEST_PLAN_ID, food, MONTH, assigned=8_000)
        resp = client.patch(f"{PLAN_URL}/budget/{food}?month={MONTH}", json={"assigned": 5_000})
        assert resp.json()["change_id"] is not None
        [move] = _moves(client)
        assert (move["from_category"]["name"], move["to_category"], move["amount"]) == (
            "Food",
            None,
            3_000,
        )
        same = client.patch(f"{PLAN_URL}/budget/{food}?month={MONTH}", json={"assigned": 5_000})
        assert same.json()["change_id"] is None


class TestRecentMoves:
    def test_newest_first_and_filtered(self, client: TestClient, db: Session):
        food, rent, _ = _cats(db)
        _change(client, "assign", (None, food, 9_000))
        _change(client, "move", (food, rent, 2_000))
        assert [m["kind"] for m in _moves(client)] == ["move", "assign"]
        assert [m["kind"] for m in _moves(client, kind="assigned")] == ["assign"]
        assert [m["kind"] for m in _moves(client, kind="moved")] == ["move"]
        assert len(_moves(client, category_id=rent)) == 1

    def test_pages(self, client: TestClient, db: Session):
        food, _, _ = _cats(db)
        for amount in (1, 2, 3):
            _change(client, "assign", (None, food, amount))
        first = client.get(f"{PLAN_URL}/budget/moves?limit=2").json()
        rest = client.get(
            f"{PLAN_URL}/budget/moves", params={"limit": 2, "cursor": first["next_cursor"]}
        ).json()
        amounts = [m["amount"] for m in first["moves"] + rest["moves"]]
        assert sorted(amounts) == [1, 2, 3] and rest["next_cursor"] is None


class TestUndoRedo:
    def test_undo_takes_it_back_and_redo_puts_it_back(self, client: TestClient, db: Session):
        food, rent, _ = _cats(db)
        make_budget_month(db, TEST_PLAN_ID, food, MONTH, assigned=10_000)
        change = _change(client, "move", (food, rent, 4_000)).json()

        undone = client.post(f"{PLAN_URL}/budget/changes/{change['id']}/undo")
        assert undone.status_code == 200 and undone.json()["undone"] is True
        assert (_assigned(client, food), _assigned(client, rent)) == (10_000, 0)
        assert _moves(client) == []

        assert client.post(f"{PLAN_URL}/budget/changes/{change['id']}/undo").status_code == 409
        assert client.post(f"{PLAN_URL}/budget/changes/{change['id']}/redo").status_code == 200
        assert (_assigned(client, food), _assigned(client, rent)) == (6_000, 4_000)
        assert len(_moves(client)) == 1

    def test_undo_survives_changes_made_in_between(self, client: TestClient, db: Session):
        food, rent, _ = _cats(db)
        first = _change(client, "assign", (None, food, 7_000)).json()
        _change(client, "assign", (None, food, 1_000))
        client.post(f"{PLAN_URL}/budget/changes/{first['id']}/undo")
        assert _assigned(client, food) == 1_000

    def test_only_its_author_can_undo(self, client: TestClient, db: Session):
        from app.models.budget_change import BudgetChange

        food, _, _ = _cats(db)
        change = _change(client, "assign", (None, food, 1_000)).json()
        db.get(BudgetChange, change["id"]).created_by = None
        db.commit()
        assert client.post(f"{PLAN_URL}/budget/changes/{change['id']}/undo").status_code == 403

    def test_auto_assign_is_one_change(self, client: TestClient, db: Session):
        food, rent, _ = _cats(db)
        make_budget_month(db, TEST_PLAN_ID, food, "2026-04", assigned=3_000)
        make_budget_month(db, TEST_PLAN_ID, rent, "2026-04", assigned=9_000)
        resp = client.post(
            f"{PLAN_URL}/budget/auto-assign",
            params={"month": MONTH, "strategy": "assigned_last_month"},
        )
        change_id = resp.json()["change_id"]
        assert len(_moves(client)) == 2
        client.post(f"{PLAN_URL}/budget/changes/{change_id}/undo")
        assert (_assigned(client, food), _assigned(client, rent)) == (0, 0)
