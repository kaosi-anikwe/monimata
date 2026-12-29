# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""The evening nudge to review."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core import clock
from app.models.nudge import Nudge
from app.models.push_device import PushDevice
from app.models.user import User
from app.services.review_nudge import nudge_to_review
from app.services.streak import count_today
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

# 19:05 in Lagos.
EVENING = datetime(2026, 12, 25, 18, 5, tzinfo=UTC)


@pytest.fixture(autouse=True)
def _no_pushes():
    with patch("app.services.push_service.send_push_notifications", return_value=[]) as send:
        yield send


@pytest.fixture()
def user(db: Session) -> User:
    make_user(db)
    user = db.get(User, TEST_USER_ID)
    assert user is not None
    user.nudge_settings = {**(user.nudge_settings or {}), "language": "formal"}
    db.commit()
    return user


@pytest.fixture()
def waiting(db: Session, user: User) -> str:
    """One transaction to review."""
    return make_transaction(
        db, TEST_PLAN_ID, make_account(db), narration="TRF TO ADA OBI", source="bank_alert"
    )


def _nudges(db: Session) -> list[Nudge]:
    return db.query(Nudge).order_by(Nudge.created_at).all()


def test_in_the_evening_when_something_waits(db: Session, waiting: str, _no_pushes):
    db.add(PushDevice(token="phone", user_id=TEST_USER_ID, platform="android"))
    db.commit()
    db.expire_all()
    with patch("app.services.nudge_engine.is_quiet", return_value=False):
        assert nudge_to_review(db, EVENING) == [TEST_USER_ID]
    [nudge] = _nudges(db)
    assert (nudge.trigger_type, nudge.title) == ("nudge", "1 transaction to review")
    assert nudge.message == "Check where it's filed, so your plan stays right."
    assert nudge.plan_id == TEST_PLAN_ID
    [message] = _no_pushes.call_args.args[0]
    assert message["channelId"] == "nudges"
    assert message["data"]["screen"] == "review"


def test_it_says_how_many(db: Session, waiting: str):
    account = make_account(db)
    make_transaction(db, TEST_PLAN_ID, account, narration="TRF TO BOLA", source="bank_alert")
    nudge_to_review(db, EVENING)
    [nudge] = _nudges(db)
    assert nudge.title == "2 transactions to review"


def test_it_names_a_running_streak(db: Session, waiting: str):
    for days in (2, 1):
        count_today(db, TEST_USER_ID, EVENING - timedelta(days=days))
    db.commit()
    nudge_to_review(db, EVENING)
    [nudge] = _nudges(db)
    assert nudge.title == "1 transaction to review"
    assert nudge.message == "Review today to keep your 2-day streak."


def test_not_when_they_already_reviewed_today(db: Session, waiting: str):
    count_today(db, TEST_USER_ID, EVENING - timedelta(hours=3))
    db.commit()
    assert nudge_to_review(db, EVENING) == []
    assert nudge_to_review(db, EVENING + timedelta(days=1)) == [TEST_USER_ID]


def test_it_gets_through_after_the_days_limit(db: Session, waiting: str, _no_pushes):
    db.add(PushDevice(token="phone", user_id=TEST_USER_ID, platform="android"))
    db.commit()
    db.expire_all()
    with (
        patch("app.services.nudge_engine.is_quiet", return_value=False),
        patch("app.services.nudge_engine._take_push_slot", return_value=False) as slot,
    ):
        nudge_to_review(db, EVENING)
    _no_pushes.assert_called_once()
    # Nor does it use one up.
    slot.assert_not_called()


def test_once_an_evening(db: Session, waiting: str):
    assert nudge_to_review(db, EVENING) == [TEST_USER_ID]
    assert nudge_to_review(db, EVENING + timedelta(minutes=15)) == []


@pytest.mark.parametrize("hours", [-1, 1])
def test_at_no_other_hour(db: Session, waiting: str, hours: int):
    assert nudge_to_review(db, EVENING + timedelta(hours=hours)) == []


def test_on_the_users_clock(db: Session, waiting: str):
    db.add(
        PushDevice(
            token="abroad", user_id=TEST_USER_ID, platform="ios", time_zone="America/New_York"
        )
    )
    db.commit()
    db.expire_all()
    assert nudge_to_review(db, EVENING) == []
    assert nudge_to_review(db, EVENING + timedelta(hours=6)) == [TEST_USER_ID]


def test_not_when_nothing_waits(db: Session, user: User):
    assert nudge_to_review(db, EVENING) == []


def test_not_about_a_locked_plan(db: Session, waiting: str):
    subscribe(db, TEST_USER_ID, days=-1)
    assert nudge_to_review(db, EVENING) == []


def test_not_with_nudges_off(db: Session, user: User, waiting: str):
    user.nudge_settings = {**user.nudge_settings, "enabled": False}
    db.commit()
    assert nudge_to_review(db, EVENING) == []


def test_it_stops_after_three_evenings_until_they_review(
    client: TestClient, db: Session, user: User, waiting: str
):
    evenings = [EVENING + timedelta(days=n) for n in range(5)]
    assert [bool(nudge_to_review(db, e)) for e in evenings] == [True, True, True, False, False]
    # Only the last is listed: the others' counts are out of date.
    assert len(_nudges(db)) == 1

    category = make_category(db, make_group(db))
    resp = client.post(
        f"{PLAN_URL}/review/categorise",
        json={"transaction_ids": [waiting], "category_id": category},
    )
    assert resp.status_code == 200
    db.expire_all()
    assert user.review_nudges == 0


def test_adding_one_isnt_an_answer(client: TestClient, db: Session, user: User, waiting: str):
    nudge_to_review(db, EVENING)
    body = {
        "account_id": make_account(db),
        "date": clock.now().isoformat(),
        "amount": 5000,
        "type": "debit",
        "narration": "Lunch",
    }
    assert client.post(f"{PLAN_URL}/transactions/manual", json=body).status_code == 201
    db.expire_all()
    assert user.review_nudges == 1


def test_filing_it_from_its_own_screen_counts_as_reviewing(
    client: TestClient, db: Session, user: User, waiting: str
):
    nudge_to_review(db, EVENING)
    category = make_category(db, make_group(db))
    # A memo answers nothing.
    client.patch(f"{PLAN_URL}/transactions/{waiting}", json={"memo": "for Ada"})
    db.expire_all()
    assert user.review_nudges == 1
    client.patch(f"{PLAN_URL}/transactions/{waiting}", json={"category_id": category})
    db.expire_all()
    assert user.review_nudges == 0
