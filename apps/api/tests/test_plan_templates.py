# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""The starter plan the onboarding questionnaire builds."""

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.category import Category, CategoryGroup
from app.services.plan_templates import (
    Debt,
    Fun,
    Goal,
    Household,
    Transport,
    build_template,
)
from tests.conftest import make_user


def _names(groups) -> dict[str, list[str]]:
    return {g.name: [c.name for c in g.categories] for g in groups}


def _build(**answers):
    return build_template(
        goals=answers.get("goals", []),
        household=answers.get("household", []),
        debts=answers.get("debts", []),
        transport=answers.get("transport", []),
        fun=answers.get("fun", []),
    )


class TestBuildTemplate:
    def test_no_answers_gives_the_essentials(self):
        assert _names(_build()) == {
            "Bills": ["Rent", "Electricity", "Internet & data", "Bank charges"],
            "Everyday": ["Groceries"],
        }

    def test_the_designs_example(self):
        # Figma "O13 — Generated plan preview": a car loan, Bolt, and fun.
        groups = _build(
            debts=[Debt.car_loan],
            transport=[Transport.bus, Transport.ride_hailing],
            fun=[Fun.eating_out, Fun.streaming, Fun.owambe],
        )
        assert _names(groups) == {
            "Bills": ["Rent", "Electricity", "Internet & data", "Bank charges"],
            "Everyday": ["Groceries", "Bolt or Uber", "Transport"],
            "Debt": ["Car loan"],
            "Fun": ["Eating out", "Owambe & events", "Streaming"],
        }
        assert groups[0].categories[0].emoji == "🏠"

    def test_one_category_per_debt_and_none_for_no_debt(self):
        groups = _names(_build(debts=[Debt.credit_card, Debt.student_loan, Debt.none]))
        assert groups["Debt"] == ["Student loan", "Credit card"]
        assert "Debt" not in _names(_build(debts=[Debt.none]))

    def test_a_category_two_answers_ask_for_appears_once(self):
        groups = _names(
            _build(
                transport=[Transport.bus, Transport.keke_or_okada, Transport.train],
                goals=[Goal.paycheck_to_paycheck, Goal.less_money_stress],
            )
        )
        assert groups["Everyday"].count("Transport") == 1
        assert groups["Savings"] == ["Emergency fund"]

    def test_answer_order_does_not_change_the_plan(self):
        a = _build(fun=[Fun.gym, Fun.travel], household=[Household.pets, Household.children])
        b = _build(fun=[Fun.travel, Fun.gym], household=[Household.children, Household.pets])
        assert _names(a) == _names(b)
        assert [g.name for g in a] == ["Bills", "Everyday", "Family", "Fun"]

    def test_household_and_goals(self):
        groups = _names(
            _build(
                household=[Household.just_me, Household.family_support],
                goals=[Goal.save_for_something_big, Goal.guilt_free_spending],
            )
        )
        assert groups["Family"] == ["Family support"]
        assert groups["Savings"] == ["Something big"]
        assert groups["Fun"] == ["Guilt-free spending"]


class TestTemplateRoute:
    def test_needs_no_account(self, unauth_client: TestClient):
        resp = unauth_client.post(
            "/plan-templates",
            json={"debts": ["car_loan"], "transport": ["own_car"], "fun": ["gifts"]},
        )
        assert resp.status_code == 200
        groups = {g["name"]: g["categories"] for g in resp.json()["groups"]}
        assert groups["Debt"] == [{"name": "Car loan", "emoji": "🚗"}]
        assert [c["name"] for c in groups["Everyday"]] == [
            "Groceries",
            "Fuel",
            "Car maintenance",
        ]

    def test_rejects_an_unknown_answer(self, unauth_client: TestClient):
        resp = unauth_client.post("/plan-templates", json={"fun": ["skydiving"]})
        assert resp.status_code == 422


class TestCreatePlanFromAnswers:
    ANSWERS = {
        # Older apps still send it here. It's ignored.
        "heard_from": "tiktok",
        "goals": ["pay_off_debt"],
        "household": ["just_me"],
        "debts": ["car_loan"],
        "transport": ["ride_hailing"],
        "fun": ["eating_out"],
    }

    def test_the_plan_matches_the_template(self, client: TestClient, db: Session):
        make_user(db)
        preview = client.post("/plan-templates", json=self.ANSWERS).json()

        resp = client.post("/plans", json={"onboarding": self.ANSWERS})

        assert resp.status_code == 201
        plan_id = resp.json()["id"]
        groups = (
            db.query(CategoryGroup)
            .filter(CategoryGroup.plan_id == plan_id)
            .order_by(CategoryGroup.sort_order)
            .all()
        )
        made = []
        for group in groups:
            cats = (
                db.query(Category)
                .filter(Category.group_id == group.id)
                .order_by(Category.sort_order)
                .all()
            )
            made.append(
                {
                    "name": group.name,
                    "categories": [{"name": c.name, "emoji": c.emoji} for c in cats],
                }
            )
        assert made == preview["groups"]

    def test_what_the_user_turned_off_is_left_out(self, client: TestClient, db: Session):
        make_user(db)
        body = {"onboarding": self.ANSWERS, "leave_out": ["Car loan", "Rent", "Not one of them"]}
        plan_id = client.post("/plans", json=body).json()["id"]
        names = {c.name for c in db.query(Category).filter(Category.plan_id == plan_id)}
        seen = client.post("/plan-templates", json=self.ANSWERS).json()["groups"]
        shown = {c["name"] for g in seen for c in g["categories"]}
        assert names == shown - {"Car loan", "Rent"}
        # Debt had nothing else in it.
        groups = db.query(CategoryGroup).filter(CategoryGroup.plan_id == plan_id)
        assert "Debt" not in {g.name for g in groups}

    def test_categories_carry_their_emoji(self, client: TestClient, db: Session):
        make_user(db)
        plan_id = client.post("/plans", json={"onboarding": self.ANSWERS}).json()["id"]
        rent = db.query(Category).filter(Category.plan_id == plan_id, Category.name == "Rent").one()
        assert rent.emoji == "🏠"
