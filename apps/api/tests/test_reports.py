"""What each Report counts, on a fixed day: 20 June 2026."""

from __future__ import annotations

import uuid
from datetime import UTC, date, datetime
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core import clock
from app.models.transaction import STARTING_BALANCE, Transaction, TransactionSplit
from tests.conftest import (
    PLAN_URL,
    TEST_PLAN_ID,
    TEST_USER_ID_2,
    make_account,
    make_category,
    make_group,
    make_transaction,
    make_user,
)

SPENDING = f"{PLAN_URL}/reports/spending"
TODAY = datetime(2026, 6, 20, 12, tzinfo=UTC)


@pytest.fixture(autouse=True)
def _on_20_june(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(clock, "now", lambda: TODAY.astimezone(clock.LAGOS))


@pytest.fixture()
def plan(db: Session) -> dict[str, str]:
    """An account and two categories."""
    make_user(db)
    group = make_group(db)
    return {
        "account": make_account(db),
        "food": make_category(db, group, name="Groceries"),
        "rent": make_category(db, group, name="Rent"),
    }


def _add(
    db: Session,
    plan: dict[str, str],
    amount: int,
    month: int,
    day: int = 10,
    *,
    to: str | None = None,
    **more: Any,
) -> str:
    """A transaction in 2026, in the category ``to`` if any."""
    return make_transaction(
        db,
        TEST_PLAN_ID,
        more.pop("account", plan["account"]),
        amount=amount,
        tx_type="debit" if amount < 0 else "credit",
        category_id=plan[to] if to else None,
        date=datetime(2026, month, day, 12, tzinfo=UTC),
        **more,
    )


def _split(db: Session, tx_id: str, lines: dict[str, int]) -> None:
    tx = db.get(Transaction, tx_id)
    assert tx is not None
    tx.is_split = True
    tx.splits = [TransactionSplit(category_id=c, amount=a) for c, a in lines.items()]
    db.commit()


def _get(client: TestClient, url: str, **params: Any) -> dict[str, Any]:
    response = client.get(url, params=params)
    assert response.status_code == 200, response.text
    return response.json()


def _month(report: dict[str, Any], month: str) -> dict[str, Any]:
    return next(m for m in report["months"] if m["month"] == month)


def _rows(period: dict[str, Any]) -> list[tuple[str | None, int]]:
    return [(r["name"], r["spent"]) for r in period["rows"]]


class TestWhatCounts:
    def test_a_refund_takes_away_from_its_category(self, client, db, plan):
        _add(db, plan, -30_000, 6, to="food")
        _add(db, plan, 5_000, 6, to="food")

        now = _get(client, f"{PLAN_URL}/reports/overview")["this_month"]
        assert (now["income"], now["spent"], now["left"]) == (0, 25_000, -25_000)
        june = _month(_get(client, SPENDING), "2026-06")
        assert _rows(june) == [("Groceries", 25_000)]
        assert june["rows"][0]["transactions"] == 2

    def test_a_split_counts_under_each_of_its_categories(self, client, db, plan):
        tx = _add(db, plan, -10_000, 6)
        _split(db, tx, {plan["food"]: 7_000, plan["rent"]: 3_000})

        june = _month(_get(client, SPENDING), "2026-06")
        assert june["spent"] == 10_000
        assert _rows(june) == [("Groceries", 7_000), ("Rent", 3_000)]

    def test_what_has_no_category_is_spending_too(self, client, db, plan):
        _add(db, plan, -4_000, 6)
        _add(db, plan, 90_000, 6)

        overview = _get(client, f"{PLAN_URL}/reports/overview")
        assert overview["this_month"]["income"] == 90_000
        assert _rows(overview["spending"]) == [(None, 4_000)]

    def test_what_was_neither_earned_nor_spent_is_left_out(self, client, db, plan):
        _add(db, plan, 500_000, 6, narration=STARTING_BALANCE)
        _add(db, plan, -2_000, 6, source="system")
        _add(db, plan, 3_000, 6, source="system")
        for amount in (-9_000, 9_000):
            half = db.get(Transaction, _add(db, plan, amount, 6))
            assert half is not None
            half.transfer_id = "6f0f4a1e-0000-4000-8000-000000000001"
        db.commit()

        overview = _get(client, f"{PLAN_URL}/reports/overview")
        assert overview["this_month"]["income"] == 0
        assert overview["this_month"]["spent"] == 0
        assert overview["first_month"] is None

    def test_history_counts(self, client, db, plan):
        later = make_account(db, start_date=date(2026, 6, 1))
        _add(db, plan, -6_000, 4, to="food", account=later, source="statement")

        report = _get(client, SPENDING)
        assert _month(report, "2026-04")["spent"] == 6_000
        assert report["first_month"] == "2026-04"

    def test_other_plans_stay_out(self, client, db, plan):
        other = make_user(db, TEST_USER_ID_2)
        make_transaction(db, other, make_account(db, other), amount=-8_000, date=TODAY)

        assert _get(client, SPENDING)["whole"]["spent"] == 0

    def test_a_month_starts_at_midnight_in_lagos(self, client, db, plan):
        make_transaction(
            db,
            TEST_PLAN_ID,
            plan["account"],
            amount=-4_000,
            date=datetime(2026, 5, 31, 23, 30, tzinfo=UTC),
        )

        report = _get(client, SPENDING)
        assert _month(report, "2026-05")["spent"] == 0
        assert _month(report, "2026-06")["spent"] == 4_000


class TestMonths:
    def test_never_fewer_than_six(self, client, db, plan):
        _add(db, plan, -1_000, 6)
        for months in ({}, {"months": 1}, {"months": 12}):
            shown = [m["month"] for m in _get(client, SPENDING, **months)["months"]]
            assert shown == [f"2026-0{m}" for m in range(1, 7)]

    def test_a_range_stops_at_the_first_transaction(self, client, db, plan):
        make_transaction(
            db,
            TEST_PLAN_ID,
            plan["account"],
            amount=-1_000,
            date=datetime(2025, 9, 5, 12, tzinfo=UTC),
        )
        for months, first, count in ((6, "2026-01", 6), (12, "2025-09", 10), (None, "2025-09", 10)):
            params = {"months": months} if months else {}
            shown = [m["month"] for m in _get(client, SPENDING, **params)["months"]]
            assert (shown[0], len(shown)) == (first, count)

    def test_the_average_is_over_months_known_in_full(self, client, db, plan):
        # March may have begun before the first transaction, and June isn't over.
        _add(db, plan, -100, 3, 28)
        _add(db, plan, -30_000, 4)
        assert _get(client, SPENDING)["average"] == 15_000  # April, and nothing in May
        _add(db, plan, -10_000, 5)
        _add(db, plan, -90_000, 6)
        assert _get(client, SPENDING)["average"] == 20_000

    def test_one_month_has_no_average(self, client, db, plan):
        _add(db, plan, -100, 4)
        _add(db, plan, -10_000, 5)
        assert _get(client, SPENDING)["average"] is None

    def test_the_whole_adds_every_month(self, client, db, plan):
        _add(db, plan, -6_000, 5, to="food")
        _add(db, plan, -4_000, 6, to="food")
        _add(db, plan, -30_000, 5, to="rent")

        whole = _get(client, SPENDING)["whole"]
        assert (whole["month"], whole["spent"]) == (None, 40_000)
        assert _rows(whole) == [("Rent", 30_000), ("Groceries", 10_000)]
        assert [r["share"] for r in whole["rows"]] == [0.75, 0.25]


class TestThisMonthAgainstTheLast:
    def test_up_to_the_same_day(self, client, db, plan):
        _add(db, plan, -100, 4)
        _add(db, plan, -5_000, 5, 20)
        _add(db, plan, -7_000, 5, 21)
        _add(db, plan, 60_000, 5, 1)
        _add(db, plan, -9_000, 6, 2)

        overview = _get(client, f"{PLAN_URL}/reports/overview")
        assert overview["this_month"]["until"] == "2026-06-20"
        assert overview["this_month"]["spent"] == 9_000
        assert overview["last_month"] == {
            "until": "2026-05-20",
            "income": 60_000,
            "spent": 5_000,
            "left": 55_000,
        }

    def test_not_with_a_month_that_began_before_the_plan_did(self, client, db, plan):
        _add(db, plan, -5_000, 5, 12)
        assert _get(client, f"{PLAN_URL}/reports/overview")["last_month"] is None

    def test_a_shorter_month_ends_first(self, client, db, plan, monkeypatch):
        monkeypatch.setattr(clock, "now", lambda: datetime(2026, 3, 31, 12, tzinfo=clock.LAGOS))
        _add(db, plan, -100, 1)
        _add(db, plan, -5_000, 2, 28)

        before = _get(client, f"{PLAN_URL}/reports/overview")["last_month"]
        assert (before["until"], before["spent"]) == ("2026-02-28", 5_000)


class TestFilters:
    def test_accounts(self, client, db, plan):
        other = make_account(db)
        _add(db, plan, -1_000, 6)
        _add(db, plan, -2_000, 6, account=other)
        assert _get(client, SPENDING, account_id=other)["whole"]["spent"] == 2_000
        both = _get(client, SPENDING, account_id=[other, plan["account"]])
        assert both["whole"]["spent"] == 3_000

    def test_categories_reach_a_splits_lines(self, client, db, plan):
        tx = _add(db, plan, -10_000, 6)
        _split(db, tx, {plan["food"]: 7_000, plan["rent"]: 3_000})
        _add(db, plan, -500, 6)

        food = _get(client, SPENDING, category_id=plan["food"])
        assert _rows(food["whole"]) == [("Groceries", 7_000)]
        assert _rows(_get(client, SPENDING, uncategorised=True)["whole"]) == [(None, 500)]
        mixed = _get(client, SPENDING, category_id=plan["rent"], uncategorised=True)
        assert mixed["whole"]["spent"] == 3_500

    def test_a_month_without_the_category_counts_in_its_average(self, client, db, plan):
        _add(db, plan, -100, 3)
        _add(db, plan, -8_000, 4, to="food")
        _add(db, plan, -500, 5, to="rent")
        assert _get(client, SPENDING, category_id=plan["food"])["average"] == 4_000

    @pytest.mark.parametrize("bad", ["not-an-id", "none"])
    def test_an_id_that_isnt_one_is_refused(self, client, plan, bad):
        assert client.get(SPENDING, params={"category_id": bad}).status_code == 422


class TestMerchants:
    def test_spending_by_who_it_went_to(self, client, db, plan):
        _add(db, plan, -3_000, 5, narration="Corner Shop", to="food")
        _add(db, plan, -2_000, 6, narration="CORNER SHOP", to="food")
        _add(db, plan, -9_000, 6, narration="Landlord", to="rent")
        _add(db, plan, -400, 6, narration="")

        whole = _get(client, SPENDING, by="merchant")["whole"]
        # The name its latest transaction shows.
        assert _rows(whole) == [("Landlord", 9_000), ("CORNER SHOP", 5_000), (None, 400)]
        assert all(r["category_id"] is None for r in whole["rows"])

        shop = whole["rows"][1]["merchant"]
        one = _get(client, SPENDING, merchant=shop)
        assert [m["spent"] for m in one["months"][-2:]] == [3_000, 2_000]

    def test_a_name_comes_from_what_was_paid_them(self, client, db, plan):
        _add(db, plan, -3_000, 6, 1, narration="TRF TO ADA OBI", source="statement")
        _add(db, plan, 1_000, 6, 9, narration="TRF FROM ADA OBI", source="statement")

        whole = _get(client, SPENDING, by="merchant")["whole"]
        assert _rows(whole) == [("TRF TO ADA OBI", 3_000)]

    def test_the_smallest_are_counted_together(self, client, db, plan):
        for i in range(33):
            _add(db, plan, -1_000 - i, 6, narration=f"Shop {uuid.uuid4().hex}")

        whole = _get(client, SPENDING, by="merchant")["whole"]
        assert len(whole["rows"]) == 30
        assert whole["rest"]["merchants"] == 3
        assert whole["rest"]["spent"] == 1_000 + 1_001 + 1_002
        assert sum(r["spent"] for r in whole["rows"]) + 3_003 == whole["spent"]


class TestSpendingTransactions:
    URL = f"{SPENDING}/transactions"

    def test_the_ones_behind_the_figure(self, client, db, plan):
        old = _add(db, plan, -1_000, 4, to="food")
        bought = _add(db, plan, -5_000, 6, 3, to="food")
        refund = _add(db, plan, 700, 6, 4, to="food")
        split = _add(db, plan, -10_000, 6, 5)
        _split(db, split, {plan["food"]: 7_000, plan["rent"]: 3_000})
        _add(db, plan, 60_000, 6)
        _add(db, plan, -200, 6, to="rent")

        june = {"first": "2026-06", "last": "2026-06"}
        found = _get(client, self.URL, category_id=plan["food"], **june)
        assert [t["id"] for t in found["items"]] == [split, refund, bought]
        assert found["total"] == 3
        since = _get(client, self.URL, category_id=plan["food"], first="2026-04", last="2026-06")
        assert since["items"][-1]["id"] == old

    def test_a_split_filed_twice_in_a_category_is_listed_once(self, client, db, plan):
        split = _add(db, plan, -10_000, 6)
        _split(db, split, {plan["food"]: 7_000, plan["rent"]: 3_000})
        found = _get(client, self.URL, first="2026-06", last="2026-06")
        assert (found["total"], len(found["items"])) == (1, 1)

    def test_pages(self, client, db, plan):
        for day in range(1, 6):
            _add(db, plan, -1_000, 6, day)
        page = _get(client, self.URL, first="2026-06", last="2026-06", limit=2, page=3)
        assert (page["total"], len(page["items"])) == (5, 1)

    def test_a_month_that_isnt_one_is_refused(self, client, plan):
        assert client.get(self.URL, params={"first": "2026-13", "last": "x"}).status_code == 422
