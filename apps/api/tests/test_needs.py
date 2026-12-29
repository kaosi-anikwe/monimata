# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""What a category needs in a month, on the Plan and when auto-assign fills it."""

from __future__ import annotations

import uuid
from datetime import UTC, date, datetime
from types import SimpleNamespace

import pytest
from dateutil.relativedelta import relativedelta
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core import clock
from app.models.category import CategoryGroup
from app.models.transaction import Transaction, TransactionSplit
from app.services.budget_engine import CategoryMonth
from app.services.budget_logic import Need, Urgency, due_in, need, saving_since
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
from tests.test_repeats import _repeating

MAY = date(2026, 5, 1)
MONTH = "2026-05"


def _target(
    frequency: str = "monthly", amount: int = 100_000, behavior: str = "set_aside", **kw
) -> SimpleNamespace:
    fields = {"day_of_week": None, "day_of_month": None, "target_date": None} | kw
    return SimpleNamespace(frequency=frequency, behavior=behavior, target_amount=amount, **fields)


def _month(carried: int = 0, assigned: int = 0, activity: int = 0, month: date = MAY):
    return CategoryMonth("c", month, carried, assigned, activity)


def _steps(found: Need) -> list[tuple[Urgency, int, int]]:
    return [(urgency, day.day, amount) for (urgency, day), amount in found.steps]


class TestTargets:
    @pytest.mark.parametrize(
        ("behavior", "carried", "assigned", "activity", "needed"),
        [
            ("set_aside", 30_000, 0, 0, 100_000),
            ("set_aside", 30_000, 60_000, 0, 40_000),
            ("set_aside", 0, 100_000, -80_000, 0),
            ("refill", 30_000, 0, 0, 70_000),
            ("refill", 30_000, 60_000, -50_000, 10_000),
            ("balance", 30_000, 60_000, -50_000, 60_000),
        ],
    )
    def test_what_each_kind_still_needs(self, behavior, carried, assigned, activity, needed):
        found = need(_target(behavior=behavior), _month(carried, assigned, activity))
        assert found.total == needed

    def test_a_day_of_the_month_comes_before_its_end(self):
        assert _steps(need(_target(day_of_month=25), _month())) == [
            (Urgency.this_month, 25, 100_000)
        ]
        for day in (None, 0):
            assert _steps(need(_target(day_of_month=day), _month()))[0][0] == Urgency.month_end
        february = _month(month=date(2026, 2, 1))
        assert _steps(need(_target(day_of_month=31), february)) == [
            (Urgency.this_month, 28, 100_000)
        ]

    def test_a_weekly_one_is_due_every_week(self):
        # Fridays in May 2026: 1, 8, 15, 22 and 29. The first is paid for, and
        # half of the second.
        found = need(_target("weekly", 10_000, day_of_week=4), _month(assigned=15_000))
        assert _steps(found) == [
            (Urgency.this_month, 8, 5_000),
            (Urgency.this_month, 15, 10_000),
            (Urgency.this_month, 22, 10_000),
            (Urgency.this_month, 29, 10_000),
        ]

    def test_nothing_asks_without_a_target(self):
        found = need(None, _month(assigned=5_000))
        assert (found.total, found.has_target) == (0, False)
        assert not need(_target("custom"), _month()).has_target  # no date


class TestSavingByADate:
    @pytest.mark.parametrize("behavior", ["set_aside", "refill"])
    @pytest.mark.parametrize("frequency", ["yearly", "custom"])
    def test_a_year_of_assigning_what_it_asks_saves_exactly_it(self, frequency, behavior):
        target = _target(frequency, 120_000_000, behavior=behavior, target_date=date(2026, 12, 20))
        saved = 0
        for n in range(1, 13):
            month = date(2026, n, 1)
            asked = need(target, _month(saved, month=month), saved=saved).total
            assert asked == 10_000_000
            # Having it, it needs nothing more this month.
            assert need(target, _month(saved, asked, month=month), saved=saved).total == 0
            saved += asked
        assert saved == 120_000_000

    def test_this_months_date_comes_before_a_later_one(self):
        now = need(_target("custom", target_date=date(2026, 5, 20)), _month())
        later = need(_target("custom", target_date=date(2026, 8, 20)), _month())
        assert now.steps == (((Urgency.this_month, date(2026, 5, 20)), 100_000),)
        assert later.steps == (((Urgency.later, date(2026, 8, 20)), 25_000),)

    def test_one_by_a_date_asks_until_its_month_ends(self):
        trip = _target("custom", target_date=date(2026, 5, 2), behavior="refill")
        assert need(trip, _month()).total == 100_000
        june = need(trip, _month(month=date(2026, 6, 1)))
        assert (june.total, june.has_target) == (0, False)

    def test_a_yearly_one_goes_on_to_next_years(self):
        target = _target("yearly", target_date=date(2024, 3, 20), created_at=None)
        assert due_in(target, date(2026, 3, 1)) == date(2026, 3, 20)
        assert due_in(target, date(2026, 4, 1)) == date(2027, 3, 20)
        assert due_in(target, date(2023, 4, 1)) == date(2024, 3, 20)

    def test_what_counts_as_saved_starts_after_the_last_one(self):
        target = _target(
            "yearly", target_date=date(2026, 3, 20), created_at=datetime(2025, 9, 9, tzinfo=UTC)
        )
        assert saving_since(target, date(2027, 3, 20)) == date(2026, 4, 1)
        assert saving_since(target, date(2026, 3, 20)) == date(2025, 4, 1)
        target.frequency = "custom"
        assert saving_since(target, date(2026, 3, 20)) == date(2025, 9, 1)


class TestRepeatsAndOverspending:
    def test_what_repeats_needs_what_available_cant_pay(self):
        repeats = [(date(2026, 5, 28), 30_000), (date(2026, 5, 14), 20_000)]
        found = need(None, _month(carried=25_000), repeats=repeats)
        assert _steps(found) == [(Urgency.this_month, 28, 25_000)]
        assert not found.has_target

    def test_a_targets_money_pays_its_repeats(self):
        rent = [(date(2026, 5, 28), 100_000)]
        assert need(_target(), _month(), repeats=rent).total == 100_000
        dearer = [(date(2026, 5, 28), 130_000)]
        assert _steps(need(_target(day_of_month=20), _month(), repeats=dearer)) == [
            (Urgency.this_month, 20, 100_000),
            (Urgency.this_month, 28, 30_000),
        ]
        # The target has all it asks, but this month's was partly spent.
        assert need(_target(), _month(0, 100_000, -40_000), repeats=rent).total == 40_000

    def test_an_overspent_category_comes_first_with_all_it_needs(self):
        assert _steps(need(None, _month(activity=-22_500))) == [(Urgency.overspent, 1, 22_500)]
        # Assigning what its target asks covers it as well.
        found = need(_target(), _month(activity=-22_500))
        assert _steps(found) == [(Urgency.overspent, 1, 100_000)]
        # Its target has all it asks, so only covering is left.
        assert need(_target(), _month(0, 100_000, -122_500)).total == 22_500


# ── Through the API ──────────────────────────────────────────────────────────


def _put_target(client: TestClient, cid: str, amount: int, **kw) -> None:
    body = {"frequency": "monthly", "target_amount": amount} | kw
    assert client.put(f"{PLAN_URL}/categories/{cid}/target", json=body).status_code == 200


def _budget(client: TestClient, month: str = MONTH) -> dict:
    return client.get(f"{PLAN_URL}/budget?month={month}").json()


def _category(client: TestClient, cid: str, month: str = MONTH) -> dict:
    groups = _budget(client, month)["groups"]
    return next(c for g in groups for c in g["categories"] if c["id"] == cid)


def _fill(client: TestClient) -> dict:
    resp = client.post(f"{PLAN_URL}/budget/auto-assign?strategy=underfunded&month={MONTH}")
    assert resp.status_code == 200, resp.text
    return resp.json()


def _income(db: Session, account: str, amount: int) -> None:
    when = datetime(2026, 5, 1, 12, tzinfo=UTC)
    make_transaction(db, TEST_PLAN_ID, account, amount=amount, tx_type="credit", date=when)


def _spend(db: Session, account: str, cid: str, amount: int) -> None:
    when = datetime(2026, 5, 2, 12, tzinfo=UTC)
    make_transaction(db, TEST_PLAN_ID, account, amount=-amount, category_id=cid, date=when)


class TestRepeatsOnThePlan:
    def test_one_due_this_month_needs_its_money_without_a_target(
        self, client: TestClient, db: Session
    ):
        make_user(db)
        rent = make_category(db, make_group(db), name="Rent")
        _repeating(db, make_account(db), date(2026, 4, 28), amount=-90_000, category_id=rent)
        make_budget_month(db, TEST_PLAN_ID, rent, "2026-04", assigned=90_000)

        cat = _category(client, rent)
        assert (cat["required_this_month"], cat["repeats_due"]) == (90_000, 90_000)
        assert cat["progress"]["needed"] == 90_000
        assert _budget(client)["needed_this_month"] == 90_000

        make_budget_month(db, TEST_PLAN_ID, rent, MONTH, assigned=90_000)
        cat = _category(client, rent)
        assert (cat["required_this_month"], cat["repeats_due"]) == (None, 90_000)

    def test_counts_every_one_still_to_come_and_stops_at_its_end(
        self, client: TestClient, db: Session
    ):
        make_user(db)
        fuel = make_category(db, make_group(db), name="Fuel")
        rule = _repeating(
            db,
            make_account(db),
            date(2026, 5, 4),
            "weekly",
            ends_on=date(2026, 6, 10),
            amount=-10_000,
            category_id=fuel,
        )
        # 11, 18 and 25 May, then 1 and 8 June.
        assert _category(client, fuel)["repeats_due"] == 30_000
        assert _category(client, fuel, "2026-06")["repeats_due"] == 20_000
        assert _category(client, fuel, "2026-07")["repeats_due"] == 0
        rule.next_due = date(2026, 5, 25)
        db.commit()
        assert _category(client, fuel)["repeats_due"] == 10_000

    def test_one_the_bank_already_reported_isnt_counted_again(
        self, client: TestClient, db: Session
    ):
        make_user(db)
        rent = make_category(db, make_group(db), name="Rent")
        account = make_account(db)
        _repeating(db, account, date(2026, 4, 28), amount=-90_000, category_id=rent)
        make_transaction(
            db,
            TEST_PLAN_ID,
            account,
            amount=-90_000,
            category_id=rent,
            date=clock.day_start(date(2026, 5, 27)),
            source="bank_alert",
        )
        assert _category(client, rent)["repeats_due"] == 0

    def test_a_split_counts_in_each_category_and_money_in_doesnt(
        self, client: TestClient, db: Session
    ):
        make_user(db)
        gid = make_group(db)
        food, home = make_category(db, gid, name="Food"), make_category(db, gid, name="Home")
        account = make_account(db)
        rule = _repeating(db, account, date(2026, 4, 9), amount=-50_000)
        tx = db.query(Transaction).filter(Transaction.recurrence_id == rule.id).one()
        tx.is_split = True
        for cid, amount in ((food, 30_000), (home, 20_000)):
            db.add(TransactionSplit(transaction_id=tx.id, category_id=cid, amount=amount))
        db.commit()
        _repeating(db, account, date(2026, 4, 9), amount=70_000, tx_type="credit", category_id=home)
        assert _category(client, food)["repeats_due"] == 30_000
        assert _category(client, home)["repeats_due"] == 20_000

    def test_a_snoozed_category_asks_for_neither(self, client: TestClient, db: Session):
        make_user(db)
        rent = make_category(db, make_group(db), name="Rent")
        account = make_account(db)
        _put_target(client, rent, 50_000)
        _repeating(db, account, date(2026, 4, 28), amount=-90_000, category_id=rent)
        client.put(f"{PLAN_URL}/categories/{rent}/snooze?month={MONTH}")
        assert _category(client, rent)["required_this_month"] == 0
        _spend(db, account, rent, 4_000)
        assert _category(client, rent)["required_this_month"] == 4_000


class TestFill:
    def test_moves_what_the_plan_says_and_then_nothing(self, client: TestClient, db: Session):
        make_user(db)
        gid = make_group(db)
        account = make_account(db)
        _income(db, account, 1_000_000)
        half = make_category(db, gid, name="Half")
        carried = make_category(db, gid, name="Carried")
        trip = make_category(db, gid, name="Trip")
        make_budget_month(db, TEST_PLAN_ID, half, MONTH, assigned=60_000)
        make_budget_month(db, TEST_PLAN_ID, carried, "2026-04", assigned=30_000)
        for cid in (half, carried):
            _put_target(client, cid, 100_000)
        _put_target(
            client,
            trip,
            120_000,
            frequency="custom",
            behavior="refill",
            target_date="2026-08-20",
        )
        needed = _budget(client)["needed_this_month"]
        assert needed == 40_000 + 100_000 + 30_000

        filled = _fill(client)
        assert (filled["total_assigned"], filled["assignments_made"]) == (needed, 3)
        assert filled["still_underfunded"] == []
        assert _budget(client)["needed_this_month"] == 0
        assert client.get(f"{PLAN_URL}/budget/underfunded?month={MONTH}").json() == []
        again = _fill(client)
        assert (again["total_assigned"], again["change_id"]) == (0, None)

    def test_goes_by_urgency_then_day_then_the_plans_order(self, client: TestClient, db: Session):
        make_user(db)
        second = make_group(db, name="Second", sort_order=1)
        first = make_group(db, name="First", sort_order=0)
        account = make_account(db)
        ids = {
            name: make_category(db, group, name=name, sort_order=order)
            for name, group, order in (
                ("later", first, 0),
                ("month end", first, 1),
                ("the 23rd", first, 2),
                ("weekly", second, 0),
                ("the 23rd too", second, 1),
                ("repeat", second, 2),
                ("overspent", second, 3),
            )
        }
        _put_target(client, ids["later"], 40_000, frequency="custom", target_date="2026-08-20")
        _put_target(client, ids["month end"], 10_000, day_of_month=0)
        _put_target(client, ids["the 23rd"], 10_000, day_of_month=23)
        _put_target(client, ids["the 23rd too"], 10_000, day_of_month=23)
        # Sundays: 3, 10, 17, 24 and 31 May.
        _put_target(client, ids["weekly"], 1_000, frequency="weekly", day_of_week=6)
        _repeating(db, account, date(2026, 4, 20), amount=-7_000, category_id=ids["repeat"])
        _spend(db, account, ids["overspent"], 5_000)
        # April's 7,000 had nothing assigned, so it comes out of this month.
        _income(db, account, 7_000)

        # What each more naira reaches, in turn.
        order = [
            ("overspent", 5_000),
            ("weekly", 3_000),
            ("repeat", 7_000),
            ("the 23rd", 10_000),
            ("the 23rd too", 10_000),
            ("weekly", 2_000),
            ("month end", 10_000),
            ("later", 10_000),
        ]
        for name, amount in order:
            before = _category(client, ids[name])["assigned"]
            _income(db, account, amount)
            filled = _fill(client)
            assert (filled["total_assigned"], filled["assignments_made"]) == (amount, 1), name
            assert _category(client, ids[name])["assigned"] == before + amount, name
        assert _budget(client)["tbb"] == 0
        assert _fill(client)["still_underfunded"] == []

    def test_says_who_it_couldnt_reach(self, client: TestClient, db: Session):
        make_user(db)
        gid = make_group(db)
        a, b = make_category(db, gid, name="A"), make_category(db, gid, name="B", sort_order=1)
        for cid in (a, b):
            _put_target(client, cid, 10_000)
        assert set(_fill(client)["still_underfunded"]) == {a, b}
        _income(db, make_account(db), 15_000)
        assert _fill(client)["still_underfunded"] == [b]
        assert _category(client, b)["required_this_month"] == 5_000

    def test_leaves_out_what_the_plan_hides(self, client: TestClient, db: Session):
        make_user(db)
        gid = make_group(db)
        old = make_category(db, gid, name="Old")
        _put_target(client, old, 10_000)
        _income(db, make_account(db), 50_000)
        group = db.get(CategoryGroup, gid)
        assert group is not None
        group.is_hidden = True
        db.commit()
        assert _fill(client)["total_assigned"] == 0


def test_overspent_categories_arent_in_whats_still_needed(client: TestClient, db: Session):
    """Spotlight lists them by themselves, and counts the others."""
    make_user(db)
    gid = make_group(db)
    over, short = make_category(db, gid, name="Over"), make_category(db, gid, name="Short")
    _spend(db, make_account(db), over, 4_000)
    _put_target(client, over, 10_000)
    _put_target(client, short, 20_000)
    assert _budget(client)["needed_this_month"] == 20_000
    cat = _category(client, over)
    assert cat["required_this_month"] == 10_000
    assert cat["progress"] == {"spent": 0, "available": 0, "needed": 6_000, "overspent": 4_000}


def test_money_a_repeat_needs_isnt_too_much(client: TestClient, db: Session):
    make_user(db)
    rent = make_category(db, make_group(db), name="Rent")
    _put_target(client, rent, 50_000)
    make_budget_month(db, TEST_PLAN_ID, rent, MONTH, assigned=90_000)
    assert _category(client, rent)["overfunded"] is True
    _repeating(db, make_account(db), date(2026, 4, 28), amount=-90_000, category_id=rent)
    assert _category(client, rent)["overfunded"] is False


def test_a_target_whose_date_has_passed_is_left_alone(client: TestClient, db: Session):
    make_user(db)
    trip = make_category(db, make_group(db), name="Trip")
    account = make_account(db)
    _income(db, account, 500_000)
    _put_target(
        client, trip, 100_000, frequency="custom", behavior="refill", target_date="2026-04-20"
    )
    assert _category(client, trip, "2026-04")["required_this_month"] == 100_000
    cat = _category(client, trip)
    assert (cat["required_this_month"], cat["cost_per_month"]) == (None, 0)
    assert _budget(client)["targets_this_month"] == 0
    assert _fill(client)["total_assigned"] == 0
    make_budget_month(db, TEST_PLAN_ID, trip, MONTH, assigned=5_000)
    assert _category(client, trip)["overfunded"] is False


def test_a_target_by_a_date_costs_the_same_every_month(client: TestClient, db: Session):
    make_user(db)
    trip = make_category(db, make_group(db), name="Trip")
    _put_target(
        client, trip, 120_000, frequency="custom", behavior="refill", target_date="2026-06-20"
    )
    for month in ("2026-03", "2026-04", "2026-05", "2026-06"):
        budget = _budget(client, month)
        assert (budget["cost_to_be_me"], budget["targets_this_month"]) == (30_000, 30_000), month
        make_budget_month(db, TEST_PLAN_ID, trip, month, assigned=30_000)
    assert _budget(client, "2026-07")["cost_to_be_me"] == 0


def test_a_yearly_target_counts_what_earlier_months_set_aside(client: TestClient, db: Session):
    make_user(db)
    insurance = make_category(db, make_group(db), name="Insurance")
    today = clock.today().replace(day=1)
    due = today + relativedelta(months=2)
    _put_target(client, insurance, 120_000, frequency="yearly", target_date=due.isoformat())
    before = f"{today - relativedelta(months=1):%Y-%m}"
    make_budget_month(db, TEST_PLAN_ID, insurance, before, assigned=90_000)
    # 30,000 left, over this month and the two after it.
    assert _category(client, insurance, f"{today:%Y-%m}")["required_this_month"] == 10_000
    assert _category(client, str(uuid.UUID(insurance)), before)["assigned"] == 90_000
