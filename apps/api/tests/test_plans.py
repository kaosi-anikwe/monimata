# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Tests for plans and membership (ADR 0005): the /plans routes, plan-scoped
access, isolation between plans, deleting a plan, and work that arrives per
user (bank alerts, notifications) finding the right plan.
"""

from __future__ import annotations

import json
import uuid
from datetime import UTC, date, datetime

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.budget import BudgetMonth
from app.models.category import Category, CategoryGroup
from app.models.nudge import Nudge
from app.models.plan import Plan, PlanMember, PlanRole
from app.models.recurring_rule import RecurringRule
from app.models.target import CategoryTarget
from app.models.transaction import Transaction, TransactionSplit
from app.services.budget_logic import DEFAULT_CATEGORIES
from app.services.held_alerts import place
from app.services.plans import create_plan, member_plan_ids
from app.ws_manager import notify_plan
from tests.conftest import (
    PLAN_URL,
    PLAN_URL_2,
    TEST_PLAN_ID,
    TEST_PLAN_ID_2,
    TEST_USER_ID,
    TEST_USER_ID_2,
    make_account,
    make_budget_month,
    make_category,
    make_group,
    make_transaction,
    make_user,
    subscribe,
)


def _join(db: Session, plan_id: str, user_id: str, role: PlanRole = PlanRole.member) -> None:
    db.add(PlanMember(plan_id=plan_id, user_id=user_id, role=role))
    db.commit()


class TestPlanRoutes:
    def test_lists_only_the_users_plans(self, client: TestClient, db: Session):
        make_user(db)
        make_user(db, TEST_USER_ID_2)

        plans = client.get("/plans").json()

        assert [(p["id"], p["role"], p["member_count"]) for p in plans] == [
            (TEST_PLAN_ID, "owner", 1)
        ]

    def test_lists_shared_plans_with_role_and_members(self, client: TestClient, db: Session):
        make_user(db)
        make_user(db, TEST_USER_ID_2)
        _join(db, TEST_PLAN_ID_2, TEST_USER_ID)

        plans = {p["id"]: p for p in client.get("/plans").json()}

        assert plans[TEST_PLAN_ID_2]["role"] == "member"
        assert plans[TEST_PLAN_ID_2]["member_count"] == 2

    def test_create_seeds_default_categories(self, client: TestClient, db: Session):
        make_user(db)

        resp = client.post("/plans", json={})

        assert resp.status_code == 201
        body = resp.json()
        assert body["name"] == "My plan"
        assert body["role"] == "owner"
        assert [m["user_id"] for m in body["members"]] == [TEST_USER_ID]
        groups = db.query(CategoryGroup).filter(CategoryGroup.plan_id == body["id"]).all()
        assert sorted(g.name for g in groups) == sorted(name for name, _ in DEFAULT_CATEGORIES)
        cats = db.query(Category).filter(Category.plan_id == body["id"]).count()
        assert cats == sum(len(c) for _, c in DEFAULT_CATEGORIES)

    def test_create_with_a_name(self, client: TestClient, db: Session):
        make_user(db)
        assert client.post("/plans", json={"name": "  Family  "}).json()["name"] == "Family"

    def test_create_with_another_plans_categories(self, client: TestClient, db: Session):
        """What that plan shows, in its order, and none of its targets or money."""
        make_user(db)
        bills = make_group(db, name="Bills", sort_order=1)
        fun = make_group(db, name="Fun", sort_order=0)
        old = make_group(db, name="Old", sort_order=2)
        gone = make_group(db, name="Gone", sort_order=3)
        rent = make_category(db, bills, name="Rent", sort_order=1, kind="rent")
        make_category(db, bills, name="Power", sort_order=0)
        make_category(db, fun, name="Owambe")
        db.get(Category, make_category(db, bills, name="Gym", sort_order=2)).is_hidden = True
        db.get(Category, make_category(db, old, name="Club")).is_hidden = True
        make_category(db, gone, name="Car")
        db.get(CategoryGroup, gone).is_hidden = True
        db.get(Category, rent).emoji = "🏠"
        db.add(CategoryTarget(category_id=rent, frequency="monthly", target_amount=5_000))
        make_budget_month(db, TEST_PLAN_ID, rent, "2026-05", assigned=9_000)
        db.commit()

        resp = client.post("/plans", json={"name": "Side hustle", "categories_from": TEST_PLAN_ID})

        assert resp.status_code == 201
        new = resp.json()["id"]
        rows = (
            db.query(CategoryGroup.name, Category)
            .join(Category, Category.group_id == CategoryGroup.id)
            .filter(CategoryGroup.plan_id == new, Category.plan_id == new)
            .order_by(CategoryGroup.sort_order, Category.sort_order)
            .all()
        )
        assert [(group, c.name, c.kind) for group, c in rows] == [
            ("Fun", "Owambe", None),
            ("Bills", "Power", None),
            ("Bills", "Rent", "rent"),
        ]
        copied = rows[-1][1]
        assert copied.emoji == "🏠"
        assert copied.target is None
        assert copied.budget_months == []
        assert db.query(CategoryGroup).filter(CategoryGroup.plan_id == new).count() == 2

    def test_only_from_a_plan_the_user_is_in(self, client: TestClient, db: Session):
        make_user(db)
        make_user(db, TEST_USER_ID_2)
        body = {"categories_from": TEST_PLAN_ID_2}

        assert client.post("/plans", json=body).status_code == 404
        assert db.query(Plan).count() == 2

        _join(db, TEST_PLAN_ID_2, TEST_USER_ID)
        assert client.post("/plans", json=body).status_code == 201

    def test_starts_from_answers_or_a_plan_not_both(self, client: TestClient, db: Session):
        make_user(db)
        body = {"categories_from": TEST_PLAN_ID, "onboarding": {}}
        assert client.post("/plans", json=body).status_code == 422

    def test_get_plan_lists_members(self, client: TestClient, db: Session):
        make_user(db)
        make_user(db, TEST_USER_ID_2)
        _join(db, TEST_PLAN_ID, TEST_USER_ID_2)

        body = client.get(PLAN_URL).json()

        assert [(m["user_id"], m["role"]) for m in body["members"]] == [
            (TEST_USER_ID, "owner"),
            (TEST_USER_ID_2, "member"),
        ]
        # Never their username, which is where their bank alerts go.
        assert body["members"][1]["name"] == "Someone"
        assert "testuser" not in str(body)

    def test_owner_renames(self, client: TestClient, db: Session):
        make_user(db)
        resp = client.patch(PLAN_URL, json={"name": "Household"})
        assert resp.status_code == 200
        assert db.get(Plan, TEST_PLAN_ID).name == "Household"

    def test_blank_name_is_rejected(self, client: TestClient, db: Session):
        make_user(db)
        assert client.patch(PLAN_URL, json={"name": "   "}).status_code == 422

    def test_member_cannot_rename_or_delete(self, client: TestClient, db: Session):
        make_user(db)
        make_user(db, TEST_USER_ID_2)
        _join(db, TEST_PLAN_ID_2, TEST_USER_ID)

        assert client.patch(PLAN_URL_2, json={"name": "Mine now"}).status_code == 403
        assert client.delete(PLAN_URL_2).status_code == 403
        assert db.get(Plan, TEST_PLAN_ID_2) is not None


class TestCurrency:
    def test_a_plan_is_in_naira_unless_told_otherwise(self, client: TestClient, db: Session):
        make_user(db)
        assert client.post("/plans", json={}).json()["currency"] == "NGN"
        assert client.get("/plans").json()[0]["currency"] == "NGN"

    def test_create_in_another_currency(self, client: TestClient, db: Session):
        make_user(db)
        body = client.post("/plans", json={"currency": "usd"}).json()
        assert body["currency"] == "USD"
        assert db.get(Plan, body["id"]).currency == "USD"

    def test_any_currency_whatever_its_decimals(self, client: TestClient, db: Session):
        make_user(db)
        for code in ("JPY", "KWD", "XOF"):
            assert client.post("/plans", json={"currency": code}).status_code == 201, code

    def test_unknown_currencies_are_refused(self, client: TestClient, db: Session):
        make_user(db)
        for code in ("XAU", "ABC", ""):
            assert client.post("/plans", json={"currency": code}).status_code == 422, code

    def test_owner_changes_the_currency_without_touching_amounts(
        self, client: TestClient, db: Session
    ):
        make_user(db)
        group = make_group(db)
        category = make_category(db, group)
        make_budget_month(db, TEST_PLAN_ID, category, "2026-12", assigned=250_000_00)

        resp = client.patch(PLAN_URL, json={"currency": "GHS"})

        assert resp.status_code == 200
        assert resp.json()["currency"] == "GHS"
        assert resp.json()["name"] == "My plan"
        assert db.query(BudgetMonth).one().assigned == 250_000_00

    def test_a_patch_needs_something_to_change(self, client: TestClient, db: Session):
        make_user(db)
        assert client.patch(PLAN_URL, json={}).status_code == 422
        assert client.patch(PLAN_URL, json={"currency": "XAU"}).status_code == 422

    def test_a_member_cannot_change_the_currency(self, client: TestClient, db: Session):
        make_user(db)
        make_user(db, TEST_USER_ID_2)
        _join(db, TEST_PLAN_ID_2, TEST_USER_ID)
        assert client.patch(PLAN_URL_2, json={"currency": "USD"}).status_code == 403


class TestSubscriptionRequired:
    """No active trial or subscription, no plan data."""

    def test_nothing_works_without_a_subscription(self, client: TestClient, db: Session):
        make_user(db, subscribed=False)

        for method, url in [
            ("post", "/plans"),
            ("get", PLAN_URL),
            ("patch", PLAN_URL),
            ("get", f"{PLAN_URL}/budget?month=2026-12"),
            ("get", f"{PLAN_URL}/accounts"),
            ("get", f"{PLAN_URL}/transactions"),
            ("get", "/nudges"),
            ("get", "/ai"),
        ]:
            resp = client.request(method, url, json={"name": "x"})
            assert resp.status_code == 402, (method, url, resp.status_code)
            assert resp.json()["detail"] == "subscription_required"

    def test_an_ended_subscription_stops_access_at_once(self, client: TestClient, db: Session):
        make_user(db)
        assert client.get(f"{PLAN_URL}/accounts").status_code == 200

        subscribe(db, TEST_USER_ID, days=-0.001)

        assert client.get(f"{PLAN_URL}/accounts").status_code == 402

    def test_the_users_own_data_can_still_be_taken_away(self, client: TestClient, db: Session):
        make_user(db, subscribed=False)
        make_user(db, TEST_USER_ID_2)
        assert [p["id"] for p in client.get("/plans").json()] == [TEST_PLAN_ID]
        assert client.get(f"{PLAN_URL}/export").status_code == 200
        assert client.get(f"{PLAN_URL_2}/export").status_code == 404

    def test_the_starter_plan_and_supported_banks_stay_open(self, client: TestClient, db: Session):
        make_user(db, subscribed=False)
        assert client.post("/plan-templates", json={}).status_code == 200
        assert client.get("/accounts/supported-banks").status_code == 200

    def test_a_plan_someone_else_owns_is_still_not_found(self, client: TestClient, db: Session):
        make_user(db, subscribed=False)
        make_user(db, TEST_USER_ID_2)
        assert client.get(PLAN_URL_2).status_code == 404

    def test_the_owners_subscription_covers_the_members(self, client: TestClient, db: Session):
        make_user(db, subscribed=False)
        make_user(db, TEST_USER_ID_2)
        _join(db, TEST_PLAN_ID_2, TEST_USER_ID)

        assert client.get(f"{PLAN_URL_2}/accounts").status_code == 200
        assert client.get("/nudges").status_code == 200
        assert [p["id"] for p in client.get("/plans").json()] == [TEST_PLAN_ID, TEST_PLAN_ID_2]
        # Their own plan isn't covered by someone else's subscription.
        assert client.get(f"{PLAN_URL}/accounts").status_code == 402
        # A new plan would be theirs, so it needs their own.
        assert client.post("/plans", json={}).status_code == 402

    def test_members_lose_access_when_the_owners_ends(self, client: TestClient, db: Session):
        make_user(db)
        make_user(db, TEST_USER_ID_2)
        _join(db, TEST_PLAN_ID_2, TEST_USER_ID)

        subscribe(db, TEST_USER_ID_2, days=-1)

        assert client.get(f"{PLAN_URL_2}/accounts").status_code == 402
        assert client.get(f"{PLAN_URL}/accounts").status_code == 200


class TestAccess:
    def test_a_plan_the_user_is_not_in_is_not_found(self, client: TestClient, db: Session):
        make_user(db)
        make_user(db, TEST_USER_ID_2)

        assert client.get(PLAN_URL_2).status_code == 404
        assert client.get(f"{PLAN_URL_2}/budget").status_code == 404
        assert client.get(f"{PLAN_URL_2}/accounts").status_code == 404

    def test_an_unknown_plan_is_not_found(self, client: TestClient, db: Session):
        make_user(db)
        assert client.get(f"/plans/{uuid.uuid4()}/transactions").status_code == 404

    def test_a_member_works_in_a_shared_plan(self, client: TestClient, db: Session):
        make_user(db)
        make_user(db, TEST_USER_ID_2)
        _join(db, TEST_PLAN_ID_2, TEST_USER_ID)
        make_account(db, TEST_PLAN_ID_2)

        assert len(client.get(f"{PLAN_URL_2}/accounts").json()) == 1

    def test_plans_do_not_see_each_others_data(self, client: TestClient, db: Session):
        make_user(db)
        make_user(db, TEST_USER_ID_2)
        _join(db, TEST_PLAN_ID_2, TEST_USER_ID)
        make_account(db, TEST_PLAN_ID_2)
        gid = make_group(db, TEST_PLAN_ID_2)
        make_category(db, gid, TEST_PLAN_ID_2)

        assert client.get(f"{PLAN_URL}/accounts").json() == []
        assert client.get(f"{PLAN_URL}/budget?month=2026-05").json()["groups"] == []

    def test_category_from_another_plan_is_refused(self, client: TestClient, db: Session):
        make_user(db)
        make_user(db, TEST_USER_ID_2)
        account = make_account(db)
        foreign_cat = make_category(db, make_group(db, TEST_PLAN_ID_2), TEST_PLAN_ID_2)

        resp = client.post(
            f"{PLAN_URL}/transactions/manual",
            json={
                "account_id": account,
                "date": "2026-05-10T12:00:00Z",
                "amount": 5_000,
                "narration": "Market",
                "type": "debit",
                "category_id": foreign_cat,
            },
        )
        assert resp.status_code == 422

    def test_manual_transaction_records_who_added_it(self, client: TestClient, db: Session):
        make_user(db)
        account = make_account(db)
        cid = make_category(db, make_group(db))

        resp = client.post(
            f"{PLAN_URL}/transactions/manual",
            json={
                "account_id": account,
                "date": "2026-05-10T12:00:00Z",
                "amount": 5_000,
                "narration": "Market",
                "type": "debit",
                "category_id": cid,
            },
        )

        assert resp.status_code == 201
        assert resp.json()["created_by"] == TEST_USER_ID
        tx = db.get(Transaction, resp.json()["id"])
        assert tx.plan_id == TEST_PLAN_ID


class TestDeletePlan:
    def test_deletes_everything_in_the_plan_and_nothing_else(self, client: TestClient, db: Session):
        make_user(db)
        make_user(db, TEST_USER_ID_2)
        account = make_account(db)
        cid = make_category(db, make_group(db))
        other = make_category(db, make_group(db), name="Rent")
        make_budget_month(db, TEST_PLAN_ID, cid, "2026-05", assigned=10_000)
        tx_id = make_transaction(db, TEST_PLAN_ID, account, category_id=cid)
        split_tx = make_transaction(db, TEST_PLAN_ID, account, amount=-4_000)
        db.add_all(
            [
                TransactionSplit(transaction_id=split_tx, category_id=cid, amount=1_000),
                TransactionSplit(transaction_id=split_tx, category_id=other, amount=3_000),
                RecurringRule(
                    plan_id=TEST_PLAN_ID,
                    frequency="monthly",
                    starts_on=date(2026, 12, 1),
                    next_due=date(2027, 1, 1),
                ),
                Nudge(user_id=TEST_USER_ID, trigger_type="x", message="m", category_id=cid),
            ]
        )
        db.commit()
        kept_account = make_account(db, TEST_PLAN_ID_2)

        assert client.delete(PLAN_URL).status_code == 204

        db.expire_all()
        assert db.get(Plan, TEST_PLAN_ID) is None
        assert db.get(Transaction, tx_id) is None
        assert db.query(Category).filter(Category.plan_id == TEST_PLAN_ID).count() == 0
        assert db.query(BudgetMonth).filter(BudgetMonth.plan_id == TEST_PLAN_ID).count() == 0
        assert db.query(RecurringRule).filter(RecurringRule.plan_id == TEST_PLAN_ID).count() == 0
        # The user's nudge survives, without the deleted category.
        nudge = db.query(Nudge).filter(Nudge.user_id == TEST_USER_ID).one()
        assert nudge.category_id is None
        # Another plan is untouched.
        assert client.get("/plans").json() == []
        from app.models.bank_account import BankAccount

        assert db.get(BankAccount, kept_account) is not None


class TestWorkArrivingPerUser:
    def test_member_plan_ids(self, db: Session):
        make_user(db)
        make_user(db, TEST_USER_ID_2)
        _join(db, TEST_PLAN_ID_2, TEST_USER_ID)

        ids = {pid for (pid,) in db.execute(member_plan_ids(TEST_USER_ID)).all()}
        assert ids == {TEST_PLAN_ID, TEST_PLAN_ID_2}

    def test_bank_alert_finds_an_account_in_any_of_the_users_plans(self, db: Session):
        make_user(db)
        make_user(db, TEST_USER_ID_2)
        account = make_account(db, TEST_PLAN_ID_2, bank_slug="gtbank")

        assert place(db, TEST_USER_ID, "gtbank", "7890").account is None

        _join(db, TEST_PLAN_ID_2, TEST_USER_ID)
        found = place(db, TEST_USER_ID, "gtbank", "7890").account
        assert found is not None and found.id == account

    def test_notify_plan_reaches_every_member(self, db: Session, _mock_redis):
        make_user(db)
        make_user(db, TEST_USER_ID_2)
        _join(db, TEST_PLAN_ID, TEST_USER_ID_2)

        notify_plan(db, TEST_PLAN_ID, ["budget"])

        published = {
            call.args[0]: json.loads(call.args[1]) for call in _mock_redis.publish.call_args_list
        }
        assert set(published) == {f"user:{TEST_USER_ID}:events", f"user:{TEST_USER_ID_2}:events"}
        assert all(
            m == {"type": "invalidate", "keys": ["budget"], "plan_id": TEST_PLAN_ID}
            for m in published.values()
        )


def test_create_plan_service_makes_the_creator_owner(db: Session):
    make_user(db)
    plan = create_plan(db, TEST_USER_ID, "Side hustle")
    db.commit()

    member = db.query(PlanMember).filter(PlanMember.plan_id == plan.id).one()
    assert (member.user_id, member.role) == (TEST_USER_ID, PlanRole.owner)
    assert plan.created_by == TEST_USER_ID
    assert plan.created_at <= datetime.now(UTC)
