# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""The Streak: what each day does for it, and what the numbers come to."""

from datetime import UTC, date, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core import clock
from app.models.bank_account import BankAccount
from app.models.held_alert import HeldAlert
from app.models.push_device import PushDevice
from app.models.streak_day import StreakDay
from app.models.transaction import Transaction
from app.models.user import User
from app.services.streak import close_all, count_today, read_streak
from tests.conftest import (
    PLAN_URL,
    TEST_PLAN_ID,
    TEST_USER_ID,
    make_account,
    make_category,
    make_group,
    make_transaction,
    make_user,
    subscribe,
)

MONDAY = date(2026, 12, 7)


def on(day: int, hour: int = 12) -> datetime:
    """Lagos time, ``day`` days after Monday."""
    moment = datetime(2026, 12, 7, hour, tzinfo=clock.LAGOS) + timedelta(days=day)
    return moment.astimezone(UTC)


@pytest.fixture()
def user(db: Session) -> User:
    make_user(db)
    user = db.get(User, TEST_USER_ID)
    assert user is not None
    return user


def _arrives(db: Session, when: datetime) -> str:
    """A transfer to a person, which waits in Review, came in then."""
    account = make_account(db)
    tx = make_transaction(db, TEST_PLAN_ID, account, narration="TRF TO ADA", source="bank_alert")
    db.query(Transaction).filter(Transaction.id == tx).update({"created_at": when})
    db.commit()
    return tx


@pytest.fixture()
def backlog(db: Session, user: User) -> str:
    """Something that has waited since before the week began."""
    return _arrives(db, on(-3))


@pytest.fixture()
def alerts(db: Session, user: User) -> None:
    """Bank Alerts that keep arriving, each already dealt with."""
    _alert_on(db, *range(-3, 10))


def _alert_on(db: Session, *days: int) -> str:
    account = make_account(db)
    for day in days:
        tx = make_transaction(db, TEST_PLAN_ID, account, source="bank_alert")
        db.query(Transaction).filter(Transaction.id == tx).update(
            {"created_at": on(day, 8), "confirmed_at": on(day, 9)}
        )
    db.commit()
    return account


def _review(db: Session, *days: int) -> None:
    for day in days:
        count_today(db, TEST_USER_ID, on(day))
        db.commit()


def _kinds(db: Session) -> dict[int, str]:
    rows = db.query(StreakDay).order_by(StreakDay.day)
    return {(row.day - MONDAY).days: row.kind for row in rows}


class TestCounting:
    def test_nothing_before_the_first_review(self, db: Session, user: User):
        streak = read_streak(db, user, on(0))
        assert (streak.days, streak.best, streak.reviewed_today) == (0, 0, False)
        assert [day.kind for day in streak.week] == [None] * 7
        assert _kinds(db) == {}

    def test_one_review_counts_however_many_wait(self, db: Session, user: User, backlog: str):
        streak = count_today(db, TEST_USER_ID, on(0))
        assert streak is not None
        assert (streak.days, streak.best, streak.reviewed_today) == (1, 1, True)

    def test_a_day_counts_once(self, db: Session, user: User):
        assert count_today(db, TEST_USER_ID, on(0)) is not None
        assert count_today(db, TEST_USER_ID, on(0, 20)) is None
        assert read_streak(db, user, on(0, 21)).days == 1

    def test_days_in_a_row_add_up(self, db: Session, user: User, backlog: str):
        _review(db, 0, 1, 2)
        assert read_streak(db, user, on(2, 20)).days == 3
        # Today still has time.
        tomorrow = read_streak(db, user, on(3, 9))
        assert (tomorrow.days, tomorrow.reviewed_today) == (3, False)


@pytest.mark.usefixtures("alerts")
class TestQuietDays:
    def test_nothing_waiting_keeps_the_streak_without_adding_to_it(self, db: Session, user: User):
        _review(db, 0)
        assert read_streak(db, user, on(6)).days == 1
        assert _kinds(db) == {0: "reviewed"} | dict.fromkeys(range(1, 6), "quiet")
        again = count_today(db, TEST_USER_ID, on(6))
        assert again is not None
        assert again.days == 2

    def test_it_doesnt_use_up_the_free_day(self, db: Session, user: User):
        _review(db, 0)
        read_streak(db, user, on(2))
        _arrives(db, on(2, 10))
        assert read_streak(db, user, on(3)).days == 1
        assert _kinds(db) == {0: "reviewed", 1: "quiet", 2: "free"}

    def test_what_comes_in_after_the_evening_can_wait(self, db: Session, user: User):
        _review(db, 0)
        _arrives(db, on(1, 20))
        assert read_streak(db, user, on(2)).days == 1
        assert _kinds(db)[1] == "quiet"

    def test_what_came_in_before_it_cant(self, db: Session, user: User):
        _review(db, 0)
        _arrives(db, on(1, 18))
        assert read_streak(db, user, on(2)).days == 1
        assert _kinds(db)[1] == "free"

    def test_what_waits_in_a_locked_plan_doesnt_hold_it_back(
        self, db: Session, user: User, backlog: str
    ):
        _review(db, 0)
        subscribe(db, TEST_USER_ID, days=-1)
        assert read_streak(db, user, on(3)).days == 1
        assert _kinds(db) == {0: "reviewed", 1: "quiet", 2: "quiet"}

    def test_an_alert_waiting_for_an_account_doesnt_hold_it_back(self, db: Session, user: User):
        _review(db, 0)
        db.add(
            HeldAlert(
                user_id=TEST_USER_ID,
                reason="unknown",
                bank_slug="testbank",
                account_ids=[],
                type="debit",
                amount=5000,
                narration="TRF TO ADA",
                date=on(1, 9),
                created_at=on(1, 9),
            )
        )
        db.commit()
        read_streak(db, user, on(2))
        assert _kinds(db)[1] == "quiet"


class TestWithoutBankAlerts:
    """Nothing would ever wait for them, so an empty day is a missed one."""

    def test_an_empty_day_is_missed(self, db: Session, user: User):
        _review(db, 0)
        streak = read_streak(db, user, on(3))
        assert (streak.days, streak.best) == (0, 1)
        assert _kinds(db) == {0: "reviewed", 1: "free", 2: "missed"}

    def test_alerts_that_stopped_dont_help(self, db: Session, user: User):
        # The last came on Monday. By Friday evening that's too long ago.
        _alert_on(db, -2, -1, 0)
        _review(db, 0)
        assert read_streak(db, user, on(5)).days == 1
        assert _kinds(db)[3] == "quiet"
        assert _kinds(db)[4] == "free"

    def test_nor_do_a_closed_accounts(self, db: Session, user: User):
        account = _alert_on(db, *range(-3, 3))
        db.query(BankAccount).filter(BankAccount.id == account).update({"closed_at": on(0)})
        db.commit()
        _review(db, 0)
        read_streak(db, user, on(2))
        assert _kinds(db)[1] == "free"

    def test_one_account_with_alerts_is_enough(self, db: Session, user: User, alerts: None):
        make_account(db)
        _review(db, 0)
        read_streak(db, user, on(2))
        assert _kinds(db)[1] == "quiet"


class TestFreeDay:
    def test_it_keeps_the_streak_without_adding_to_it(self, db: Session, user: User, backlog: str):
        _review(db, 0, 1, 3)
        streak = read_streak(db, user, on(3))
        assert streak.days == 3
        assert [day.kind for day in streak.week][:4] == ["reviewed", "reviewed", "free", "reviewed"]

    def test_a_second_missed_day_that_week_ends_it(self, db: Session, user: User, backlog: str):
        _review(db, 0, 1, 3)
        streak = read_streak(db, user, on(5))
        assert (streak.days, streak.best) == (0, 3)
        assert _kinds(db)[4] == "missed"

    def test_two_missed_days_in_a_row_end_it(self, db: Session, user: User, backlog: str):
        _review(db, 0)
        assert read_streak(db, user, on(3)).days == 0

    def test_each_week_has_its_own(self, db: Session, user: User, backlog: str):
        # Sunday, then Monday.
        _review(db, 5)
        streak = read_streak(db, user, on(8))
        assert streak.days == 1
        assert _kinds(db) == {5: "reviewed", 6: "free", 7: "free"}


class TestAfterABreak:
    def test_it_starts_again_with_a_review(self, db: Session, user: User, backlog: str):
        _review(db, 0, 1, 2)
        assert read_streak(db, user, on(10)).days == 0
        # Nothing is written for the days when none runs.
        assert max(_kinds(db)) == 4
        again = count_today(db, TEST_USER_ID, on(10))
        assert again is not None
        assert (again.days, again.best) == (1, 3)

    def test_a_quiet_day_doesnt_start_one(self, db: Session, user: User, backlog: str):
        _review(db, 0)
        read_streak(db, user, on(3))
        db.query(Transaction).delete()
        db.commit()
        assert read_streak(db, user, on(6)).days == 0


class TestTheUsersClock:
    @pytest.fixture()
    def in_tokyo(self, db: Session, user: User) -> User:
        db.add(
            PushDevice(token="t", user_id=TEST_USER_ID, platform="android", time_zone="Asia/Tokyo")
        )
        db.commit()
        db.expire_all()
        return user

    def test_a_day_is_theirs(self, db: Session, in_tokyo: User):
        # 20:00 on Monday in Lagos is Tuesday morning in Tokyo.
        streak = count_today(db, TEST_USER_ID, on(0, 20))
        assert streak is not None
        assert streak.today == MONDAY + timedelta(days=1)

    def test_the_job_waits_for_their_midnight(self, db: Session, in_tokyo: User, alerts: None):
        count_today(db, TEST_USER_ID, on(0, 9))
        db.commit()
        # 23:45 on Tuesday in Tokyo, then 00:15 on Wednesday.
        assert close_all(db, on(1, 15) + timedelta(minutes=45)) == 0
        assert close_all(db, on(1, 16) + timedelta(minutes=15)) == 1
        assert _kinds(db) == {0: "reviewed", 1: "quiet"}


class TestTheJob:
    def test_it_settles_yesterday_once(self, db: Session, user: User, alerts: None):
        _review(db, 0)
        assert close_all(db, on(1)) == 0
        assert close_all(db, on(2)) == 1
        assert close_all(db, on(2, 13)) == 0
        assert _kinds(db) == {0: "reviewed", 1: "quiet"}

    def test_a_later_answer_doesnt_change_a_settled_day(
        self, db: Session, user: User, backlog: str, alerts: None
    ):
        _review(db, 0)
        close_all(db, on(2))
        db.query(Transaction).filter(Transaction.id == backlog).delete()
        db.commit()
        close_all(db, on(3))
        assert _kinds(db) == {0: "reviewed", 1: "free", 2: "quiet"}

    def test_it_leaves_a_streak_that_ended(self, db: Session, user: User, backlog: str):
        _review(db, 0)
        assert close_all(db, on(4)) == 1
        assert close_all(db, on(5)) == 0


class TestRoutes:
    def test_reading_it(self, client: TestClient, db: Session, user: User):
        today = clock.today()
        count_today(db, TEST_USER_ID)
        db.commit()
        body = client.get("/streak").json()
        assert (body["today"], body["days"], body["best"]) == (today.isoformat(), 1, 1)
        assert body["reviewed_today"] is True
        assert body["week"][today.weekday()] == {"day": today.isoformat(), "kind": "reviewed"}
        assert len(body["week"]) == 7

    def test_the_first_answer_of_the_day_says_so(self, client: TestClient, db: Session, user: User):
        category = make_category(db, make_group(db))
        first, second = _arrives(db, on(0)), _arrives(db, on(0))

        def file(tx: str) -> dict:
            body = {"transaction_ids": [tx], "category_id": category}
            return client.post(f"{PLAN_URL}/review/categorise", json=body).json()

        done = file(first)
        assert (done["streak"]["days"], done["streak"]["reviewed_today"]) == (1, True)
        assert file(second)["streak"] is None

    def test_undoing_it_keeps_the_day(self, client: TestClient, db: Session, user: User):
        category = make_category(db, make_group(db))
        body = {"transaction_ids": [_arrives(db, on(0))], "category_id": category}
        done = client.post(f"{PLAN_URL}/review/categorise", json=body).json()
        undone = client.post(f"{PLAN_URL}/review/undo/{done['undo_id']}")
        assert undone.status_code < 300, undone.text
        assert client.get("/streak").json()["days"] == 1


class TestTransactions:
    """Adding one and changing one count the day, as reviewing does."""

    @pytest.fixture()
    def account(self, db: Session, user: User) -> str:
        return make_account(db)

    @pytest.fixture()
    def tx(self, db: Session, account: str) -> str:
        return make_transaction(db, TEST_PLAN_ID, account)

    @staticmethod
    def _counted(client: TestClient) -> bool:
        return client.get("/streak").json()["reviewed_today"]

    @pytest.mark.parametrize("from_receipt", [False, True])
    def test_adding_one(self, client: TestClient, db: Session, account: str, from_receipt: bool):
        body = {
            "account_id": account,
            "date": clock.now().isoformat(),
            "amount": 5000,
            "type": "debit",
            "narration": "Lunch",
            "from_receipt": from_receipt,
        }
        added = client.post(f"{PLAN_URL}/transactions/manual", json=body)
        assert added.status_code == 201, added.text
        assert added.json()["streak"]["days"] == 1
        assert self._counted(client)

    def test_adding_a_transfer(self, client: TestClient, db: Session, account: str):
        body = {
            "from_account_id": account,
            "to_account_id": make_account(db),
            "date": clock.now().isoformat(),
            "amount": 5000,
        }
        added = client.post(f"{PLAN_URL}/transactions/transfers", json=body)
        assert added.status_code == 201, added.text
        assert added.json()["streak"]["days"] == 1
        assert self._counted(client)

    @pytest.mark.parametrize(
        ("method", "path", "body"),
        [
            ("PATCH", "", {"memo": "With Ada"}),
            ("POST", "/transfer", {}),
            ("PUT", "/repeat", {"frequency": "monthly"}),
        ],
    )
    def test_changing_one(self, client: TestClient, tx: str, method: str, path: str, body: dict):
        done = client.request(method, f"{PLAN_URL}/transactions/{tx}{path}", json=body)
        assert done.status_code == 200, done.text
        assert done.json()["streak"]["days"] == 1
        assert self._counted(client)

    def test_splitting_one_and_putting_it_back(self, client: TestClient, db: Session, tx: str):
        group = make_group(db)
        lines = [{"category_id": make_category(db, group), "amount": 2500} for _ in range(2)]
        for method, body in (("POST", {"splits": lines}), ("DELETE", None)):
            db.query(StreakDay).delete()
            db.commit()
            done = client.request(method, f"{PLAN_URL}/transactions/{tx}/split", json=body)
            assert done.status_code == 200, done.text
            assert done.json()["streak"]["days"] == 1
            assert self._counted(client)

    def test_deleting_one_doesnt(self, client: TestClient, tx: str):
        assert client.delete(f"{PLAN_URL}/transactions/{tx}").status_code == 204
        assert not self._counted(client)

    def test_a_change_thats_refused_doesnt(self, client: TestClient, tx: str):
        body = {"account_id": TEST_PLAN_ID}
        assert client.patch(f"{PLAN_URL}/transactions/{tx}", json=body).status_code == 422
        assert not self._counted(client)

    def test_only_the_days_first_change_says_so(self, client: TestClient, tx: str):
        url = f"{PLAN_URL}/transactions/{tx}"
        first = client.patch(url, json={"memo": "With Ada"}).json()["streak"]
        assert (first["days"], first["reviewed_today"]) == (1, True)
        assert client.patch(url, json={"memo": "With Obi"}).json()["streak"] is None
        assert client.get(url).json()["streak"] is None
