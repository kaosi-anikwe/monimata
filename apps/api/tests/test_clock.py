"""Days and months follow the calendar in Lagos (Q47).

Most tests use one moment: 23:30 UTC on 31 May 2026, which is 00:30 on
1 June in Lagos. Everything that groups by day or month must put it in June.
"""

from __future__ import annotations

import uuid
from datetime import UTC, date, datetime

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core import clock
from app.models.user_ai_usage_log import UserAiUsageLog
from app.services.budget_engine import Ledger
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

JUST_AFTER_MIDNIGHT = datetime(2026, 5, 31, 23, 30, tzinfo=UTC)
MAY, JUNE = date(2026, 5, 1), date(2026, 6, 1)


class TestHelpers:
    def test_a_moment_belongs_to_its_day_and_month_in_lagos(self):
        assert clock.local_date(JUST_AFTER_MIDNIGHT) == date(2026, 6, 1)
        assert clock.month_of(JUST_AFTER_MIDNIGHT) == JUNE
        assert clock.month_of(datetime(2026, 5, 31, 22, 59, tzinfo=UTC)) == MAY

    def test_a_naive_moment_is_taken_as_utc(self):
        assert clock.month_of(datetime(2026, 5, 31, 23, 30)) == JUNE

    def test_month_bounds_run_from_lagos_midnight_to_lagos_midnight(self):
        start, end = clock.month_bounds(date(2026, 12, 15))
        assert start.astimezone(UTC) == datetime(2026, 11, 30, 23, tzinfo=UTC)
        assert end.astimezone(UTC) == datetime(2026, 12, 31, 23, tzinfo=UTC)

    def test_day_bounds(self):
        start, end = clock.day_bounds(date(2026, 6, 1))
        assert start.astimezone(UTC) == datetime(2026, 5, 31, 23, tzinfo=UTC)
        assert end.astimezone(UTC) == datetime(2026, 6, 1, 23, tzinfo=UTC)

    def test_today_follows_lagos(self, monkeypatch: pytest.MonkeyPatch):
        monkeypatch.setattr(clock, "now", lambda: JUST_AFTER_MIDNIGHT.astimezone(clock.LAGOS))
        assert clock.today() == date(2026, 6, 1)
        assert clock.current_month() == JUNE


def _setup(db: Session) -> tuple[str, str]:
    make_user(db)
    account = make_account(db)
    return account, make_category(db, make_group(db))


class TestBudget:
    def test_spending_counts_in_the_lagos_month(self, db: Session):
        account, food = _setup(db)
        make_transaction(
            db, TEST_PLAN_ID, account, amount=-4_000, category_id=food, date=JUST_AFTER_MIDNIGHT
        )

        ledger = Ledger.load(db, TEST_PLAN_ID, today=JUNE)
        assert ledger.category(food, MAY).activity == 0
        assert ledger.category(food, JUNE).activity == -4_000

    def test_income_is_ready_to_assign_from_the_lagos_month(self, db: Session):
        account, _ = _setup(db)
        make_transaction(
            db, TEST_PLAN_ID, account, amount=50_000, tx_type="credit", date=JUST_AFTER_MIDNIGHT
        )

        ledger = Ledger.load(db, TEST_PLAN_ID, today=MAY)
        assert ledger.ready_to_assign(MAY) == 0
        assert ledger.ready_to_assign(JUNE) == 50_000


class TestReports:
    def test_monthly_summary(self, client: TestClient, db: Session):
        account, food = _setup(db)
        make_transaction(
            db, TEST_PLAN_ID, account, amount=-4_000, category_id=food, date=JUST_AFTER_MIDNIGHT
        )

        may = client.get(f"{PLAN_URL}/reports/monthly-summary?month=2026-05").json()
        june = client.get(f"{PLAN_URL}/reports/monthly-summary?month=2026-06").json()
        assert may["total_expenses"] == 0
        assert june["total_expenses"] == 4_000

    def test_cash_flow_groups_by_lagos_day(self, client: TestClient, db: Session):
        account, _ = _setup(db)
        make_transaction(db, TEST_PLAN_ID, account, amount=-4_000, date=JUST_AFTER_MIDNIGHT)

        resp = client.get(
            f"{PLAN_URL}/reports/cash-flow?start=2026-06&end=2026-06&granularity=daily"
        )
        assert resp.status_code == 200
        points = resp.json()["points"]
        assert [(p["period"], p["outflow"]) for p in points] == [("2026-06-01", 4_000)]


class TestTransactionDateFilters:
    def test_dates_are_lagos_days(self, client: TestClient, db: Session):
        account, _ = _setup(db)
        make_transaction(db, TEST_PLAN_ID, account, date=JUST_AFTER_MIDNIGHT)

        def total(query: str) -> int:
            return client.get(f"{PLAN_URL}/transactions?{query}").json()["total"]

        assert total("start_date=2026-06-01") == 1
        assert total("end_date=2026-05-31") == 0
        assert total("start_date=2026-06-01&end_date=2026-06-01") == 1


class TestAiUsage:
    def test_this_months_usage_is_the_lagos_month(
        self, client: TestClient, db: Session, monkeypatch: pytest.MonkeyPatch
    ):
        account, _ = _setup(db)
        tx = make_transaction(db, TEST_PLAN_ID, account)
        for moment in (JUST_AFTER_MIDNIGHT, datetime(2026, 5, 31, 22, 30, tzinfo=UTC)):
            db.add(
                UserAiUsageLog(
                    id=str(uuid.uuid4()),
                    user_id=TEST_USER_ID,
                    transaction_id=tx,
                    provider="gemini",
                    prompt_tokens=10,
                    completion_tokens=5,
                    timestamp=moment,
                )
            )
        db.commit()
        monkeypatch.setattr(clock, "now", lambda: datetime(2026, 6, 15, 12, tzinfo=clock.LAGOS))

        data = client.get("/ai/usage").json()
        assert data["current_month_calls"] == 1
