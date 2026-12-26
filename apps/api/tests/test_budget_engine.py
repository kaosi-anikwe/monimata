# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Tests for the budget engine (app.services.budget_engine) and the routes
whose budget figures it now calculates.

Months are 2026 calendar months. Ledger tests pass ``today`` explicitly so
the Ready to Assign horizon does not depend on when the suite runs.
"""

from __future__ import annotations

from datetime import UTC, date, datetime

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.clock import month_of
from app.models.transaction import Transaction, TransactionSplit
from app.services.budget_engine import Ledger
from tests.conftest import (
    PLAN_URL,
    TEST_PLAN_ID,
    TEST_PLAN_ID_2,
    TEST_USER_ID_2,
    make_account,
    make_budget_month,
    make_category,
    make_group,
    make_transaction,
    make_user,
)

JAN, FEB, MAR, APR = date(2026, 1, 1), date(2026, 2, 1), date(2026, 3, 1), date(2026, 4, 1)


def _on(month: date, day: int = 10) -> datetime:
    return datetime(month.year, month.month, day, 12, tzinfo=UTC)


def _setup(db: Session) -> tuple[str, str, str]:
    """A user with one account and two categories. Returns (account, food, rent)."""
    make_user(db)
    account_id = make_account(db)
    gid = make_group(db)
    return account_id, make_category(db, gid, name="Food"), make_category(db, gid, name="Rent")


def _income(db: Session, account_id: str, amount: int, month: date) -> None:
    make_transaction(db, TEST_PLAN_ID, account_id, amount=amount, tx_type="credit", date=_on(month))


def _spend(db: Session, account_id: str, category_id: str, amount: int, month: date, **kw) -> str:
    return make_transaction(
        db,
        TEST_PLAN_ID,
        account_id,
        amount=-amount,
        category_id=category_id,
        date=_on(month, kw.pop("day", 10)),
        **kw,
    )


def _ledger(db: Session, today: date = APR) -> Ledger:
    return Ledger.load(db, TEST_PLAN_ID, today=today)


class TestActivity:
    def test_sums_categorised_transactions_in_the_month(self, db: Session):
        account, food, _ = _setup(db)
        _spend(db, account, food, 3_000, JAN)
        _spend(db, account, food, 2_000, JAN, day=28)
        _spend(db, account, food, 9_000, FEB)

        ledger = _ledger(db)
        assert ledger.category(food, JAN).activity == -5_000
        assert ledger.category(food, FEB).activity == -9_000

    def test_counts_statement_rows_but_not_other_plans(self, db: Session):
        account, food, _ = _setup(db)
        _spend(db, account, food, 3_000, JAN, source="statement")
        make_user(db, TEST_USER_ID_2)
        other_account = make_account(db, TEST_PLAN_ID_2)
        make_transaction(
            db, TEST_PLAN_ID_2, other_account, amount=-7_000, category_id=food, date=_on(JAN)
        )

        assert _ledger(db).category(food, JAN).activity == -3_000

    def test_split_lines_count_toward_their_categories(self, db: Session):
        account, food, rent = _setup(db)
        tx_id = _spend(db, account, None, 10_000, JAN)  # type: ignore[arg-type]
        tx = db.get(Transaction, tx_id)
        tx.is_split = True  # type: ignore[union-attr]
        db.add_all(
            [
                TransactionSplit(transaction_id=tx_id, category_id=food, amount=4_000),
                TransactionSplit(transaction_id=tx_id, category_id=rent, amount=6_000),
            ]
        )
        db.commit()

        ledger = _ledger(db)
        assert ledger.category(food, JAN).activity == -4_000
        assert ledger.category(rent, JAN).activity == -6_000
        # The split parent has no category, but it is not income either.
        assert ledger.ready_to_assign(JAN) == 0


class TestAvailable:
    def test_positive_balance_carries_into_later_months(self, db: Session):
        account, food, _ = _setup(db)
        make_budget_month(db, TEST_PLAN_ID, food, "2026-01", assigned=10_000)
        _spend(db, account, food, 4_000, JAN)

        ledger = _ledger(db)
        jan, mar = ledger.category(food, JAN), ledger.category(food, MAR)
        assert jan.available == 6_000
        # February has no data; the carry passes through it.
        assert (mar.carried_over, mar.assigned, mar.activity, mar.available) == (6_000, 0, 0, 6_000)

    def test_overspending_does_not_carry_into_the_category(self, db: Session):
        account, food, _ = _setup(db)
        make_budget_month(db, TEST_PLAN_ID, food, "2026-01", assigned=5_000)
        _spend(db, account, food, 8_000, JAN)

        ledger = _ledger(db)
        assert ledger.category(food, JAN).available == -3_000
        assert ledger.category(food, FEB).carried_over == 0

    def test_backdated_spending_updates_later_months_at_once(self, db: Session):
        account, food, _ = _setup(db)
        make_budget_month(db, TEST_PLAN_ID, food, "2026-01", assigned=10_000)
        assert _ledger(db).category(food, MAR).carried_over == 10_000

        _spend(db, account, food, 4_000, JAN)

        assert _ledger(db).category(food, MAR).carried_over == 6_000

    def test_category_without_data_is_all_zero(self, db: Session):
        _, food, _ = _setup(db)
        cm = _ledger(db).category(food, JAN)
        assert (cm.carried_over, cm.assigned, cm.activity, cm.available) == (0, 0, 0, 0)


class TestReadyToAssign:
    def test_income_minus_assigned(self, db: Session):
        account, food, rent = _setup(db)
        _income(db, account, 100_000, JAN)
        make_budget_month(db, TEST_PLAN_ID, food, "2026-01", assigned=30_000)
        make_budget_month(db, TEST_PLAN_ID, rent, "2026-01", assigned=50_000)

        assert _ledger(db, today=JAN).ready_to_assign(JAN) == 20_000

    def test_future_assignments_count_now(self, db: Session):
        account, food, _ = _setup(db)
        _income(db, account, 100_000, JAN)
        make_budget_month(db, TEST_PLAN_ID, food, "2026-03", assigned=40_000)

        assert _ledger(db, today=JAN).ready_to_assign(JAN) == 60_000

    def test_overspending_comes_out_the_following_month(self, db: Session):
        account, food, _ = _setup(db)
        _income(db, account, 100_000, JAN)
        make_budget_month(db, TEST_PLAN_ID, food, "2026-01", assigned=100_000)
        _spend(db, account, food, 120_000, JAN)

        ledger = _ledger(db, today=FEB)
        assert ledger.ready_to_assign(JAN) == 0
        assert ledger.ready_to_assign(FEB) == -20_000

    def test_negative_carries_forward(self, db: Session):
        account, food, _ = _setup(db)
        _income(db, account, 10_000, JAN)
        make_budget_month(db, TEST_PLAN_ID, food, "2026-01", assigned=25_000)

        # Over-assigning is not forgiven when the month changes.
        assert _ledger(db, today=MAR).ready_to_assign(MAR) == -15_000

    def test_old_income_still_counts(self, db: Session):
        account, _, _ = _setup(db)
        _income(db, account, 50_000, date(2024, 1, 1))

        assert _ledger(db).ready_to_assign(APR) == 50_000

    def test_statement_rows_are_income(self, db: Session):
        account, _, _ = _setup(db)
        make_transaction(
            db,
            TEST_PLAN_ID,
            account,
            amount=80_000,
            tx_type="credit",
            date=_on(JAN),
            source="statement",
        )
        assert _ledger(db).ready_to_assign(JAN) == 80_000

    def test_past_month_sees_income_received_since(self, db: Session):
        account, food, _ = _setup(db)
        _income(db, account, 40_000, MAR)
        make_budget_month(db, TEST_PLAN_ID, food, "2026-03", assigned=40_000)

        # Viewing January in April: March income and assignment both count.
        assert _ledger(db, today=APR).ready_to_assign(JAN) == 0

    def test_future_income_waits_for_its_month(self, db: Session):
        account, _, _ = _setup(db)
        _income(db, account, 40_000, MAR)

        ledger = _ledger(db, today=JAN)
        assert ledger.ready_to_assign(JAN) == 0
        assert ledger.ready_to_assign(MAR) == 40_000


def test_month_of_uses_lagos_time():
    # 23:30 on 31 Jan in UTC is 00:30 on 1 Feb in Lagos.
    assert month_of(datetime(2026, 1, 31, 23, 30, tzinfo=UTC)) == FEB


# ── Routes: each change is counted exactly once ─────────────────────────────


def _food_activity(client: TestClient, food: str, month: str = "2026-01") -> int:
    data = client.get(f"{PLAN_URL}/budget?month={month}").json()
    return next(c for g in data["groups"] for c in g["categories"] if c["id"] == food)["activity"]


class TestRoutesCountOnce:
    def test_manual_transaction(self, client: TestClient, db: Session):
        account, food, _ = _setup(db)
        resp = client.post(
            f"{PLAN_URL}/transactions/manual",
            json={
                "account_id": account,
                "date": "2026-01-10T12:00:00Z",
                "amount": 5_000,
                "narration": "Market",
                "type": "debit",
                "category_id": food,
            },
        )
        assert resp.status_code == 201
        assert _food_activity(client, food) == -5_000

    def test_edit_amount_date_and_category(self, client: TestClient, db: Session):
        account, food, rent = _setup(db)
        tx_id = _spend(db, account, food, 5_000, JAN)

        client.patch(f"{PLAN_URL}/transactions/{tx_id}", json={"amount": 7_000})
        assert _food_activity(client, food) == -7_000

        client.patch(f"{PLAN_URL}/transactions/{tx_id}", json={"date": "2026-02-03T12:00:00Z"})
        assert _food_activity(client, food) == 0
        assert _food_activity(client, food, "2026-02") == -7_000

        client.patch(f"{PLAN_URL}/transactions/{tx_id}", json={"category_id": rent})
        assert _food_activity(client, food, "2026-02") == 0
        assert _food_activity(client, rent, "2026-02") == -7_000

    def test_filed_in_review(self, client: TestClient, db: Session):
        account, food, _ = _setup(db)
        tx_id = _spend(db, account, None, 5_000, JAN)  # type: ignore[arg-type]

        resp = client.post(
            f"{PLAN_URL}/review/categorise",
            json={"transaction_ids": [tx_id], "category_id": food},
        )
        assert resp.status_code == 200
        assert _food_activity(client, food) == -5_000

    def test_split_and_unsplit(self, client: TestClient, db: Session):
        account, food, rent = _setup(db)
        tx_id = _spend(db, account, food, 10_000, JAN)

        resp = client.post(
            f"{PLAN_URL}/transactions/{tx_id}/split",
            json={
                "splits": [
                    {"category_id": food, "amount": 3_000},
                    {"category_id": rent, "amount": 7_000},
                ]
            },
        )
        assert resp.status_code == 200
        assert _food_activity(client, food) == -3_000
        assert _food_activity(client, rent) == -7_000

        client.delete(f"{PLAN_URL}/transactions/{tx_id}/split")
        assert _food_activity(client, food) == 0
        assert _food_activity(client, rent) == 0

    def test_delete(self, client: TestClient, db: Session):
        account, food, _ = _setup(db)
        tx_id = _spend(db, account, food, 5_000, JAN)
        assert client.delete(f"{PLAN_URL}/transactions/{tx_id}").status_code == 204
        assert _food_activity(client, food) == 0


class TestBudgetRoutes:
    def test_assignment_returns_calculated_figures(self, client: TestClient, db: Session):
        account, food, _ = _setup(db)
        make_budget_month(db, TEST_PLAN_ID, food, "2026-01", assigned=10_000)
        _spend(db, account, food, 4_000, FEB)

        resp = client.patch(f"{PLAN_URL}/budget/{food}?month=2026-02", json={"assigned": 1_000})

        assert resp.status_code == 200
        body = resp.json()
        assert (body["carried_over"], body["assigned"], body["activity"], body["available"]) == (
            10_000,
            1_000,
            -4_000,
            7_000,
        )

    def test_move_money_checks_available(self, client: TestClient, db: Session):
        account, food, rent = _setup(db)
        make_budget_month(db, TEST_PLAN_ID, food, "2026-01", assigned=10_000)
        _spend(db, account, food, 8_000, JAN)

        def move(amount: int) -> int:
            body = {
                "kind": "move",
                "month": "2026-01",
                "moves": [{"from_category_id": food, "to_category_id": rent, "amount": amount}],
            }
            return client.post(f"{PLAN_URL}/budget/changes", json=body).status_code

        assert move(3_000) == 422
        assert move(2_000) == 201
        assert _food_activity(client, food) == -8_000

    def test_ready_to_assign_route(self, client: TestClient, db: Session):
        account, food, _ = _setup(db)
        _income(db, account, 100_000, JAN)
        make_budget_month(db, TEST_PLAN_ID, food, "2026-01", assigned=30_000)

        assert client.get(f"{PLAN_URL}/budget/tbb?month=2026-01").json()["tbb"] == 70_000

    def test_rejects_a_malformed_month(self, client: TestClient, db: Session):
        _setup(db)
        assert client.get(f"{PLAN_URL}/budget?month=2026-13").status_code == 422
