# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Tests for the nudges router: lists by kind, unread counts, settings and
the phones that receive pushes."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from tests.conftest import TEST_PLAN_ID, TEST_USER_ID, TEST_USER_ID_2, make_user

TOKEN = "ExponentPushToken[phone-one]"


def _make_nudge(db: Session, user_id: str = TEST_USER_ID, **kwargs) -> str:
    from app.models.nudge import Nudge

    nudge_id = str(uuid.uuid4())
    db.add(
        Nudge(
            id=nudge_id,
            user_id=user_id,
            plan_id=kwargs.get("plan_id"),
            trigger_type=kwargs.get("trigger_type", "nudge"),
            title=kwargs.get("title", "Test Nudge"),
            message=kwargs.get("message", "This is a test nudge"),
            context=kwargs.get("context"),
            is_opened=kwargs.get("is_opened", False),
            is_dismissed=kwargs.get("is_dismissed", False),
            delivered_at=kwargs.get("delivered_at", datetime.now(UTC)),
            created_at=kwargs.get("created_at", datetime.now(UTC)),
            category_id=kwargs.get("category_id"),
        )
    )
    db.commit()
    return nudge_id


class TestCategoryNudges:
    def test_unread_ones_about_a_category_or_a_plans_categories(
        self, client: TestClient, db: Session
    ):
        from tests.conftest import make_category, make_group

        make_user(db)
        gid = make_group(db)
        rent = make_category(db, gid, name="Rent")
        food = make_category(db, gid, name="Food")
        about_rent = _make_nudge(db, category_id=rent)
        _make_nudge(db, category_id=rent, is_opened=True)
        about_food = _make_nudge(db, category_id=food)
        _make_nudge(db)  # about no category

        def ids(query: str) -> set[str]:
            return {n["id"] for n in client.get(f"/nudges?{query}").json()["nudges"]}

        assert ids(f"unread=true&category_id={rent}") == {about_rent}
        assert ids(f"unread=true&plan_id={TEST_PLAN_ID}") == {about_rent, about_food}


class TestListNudges:
    def test_empty_list(self, client: TestClient, db: Session):
        make_user(db)
        resp = client.get("/nudges")
        assert resp.status_code == 200
        assert resp.json() == {"nudges": [], "next_cursor": None}

    def test_nudges_and_updates_are_listed_apart(self, client: TestClient, db: Session):
        make_user(db)
        nudge = _make_nudge(db, plan_id=TEST_PLAN_ID)
        update = _make_nudge(db, trigger_type="statement_processed")

        nudges = client.get("/nudges?kind=nudge").json()["nudges"]
        updates = client.get("/nudges?kind=update").json()["nudges"]

        assert [n["id"] for n in nudges] == [nudge]
        assert nudges[0]["kind"] == "nudge"
        assert nudges[0]["plan_id"] == TEST_PLAN_ID
        assert [n["id"] for n in updates] == [update]
        assert updates[0]["kind"] == "update"

    def test_newest_first_by_cursor(self, client: TestClient, db: Session):
        make_user(db)
        start = datetime(2026, 12, 1, tzinfo=UTC)
        ids = [
            _make_nudge(db, message=f"nudge-{i}", created_at=start + timedelta(hours=i))
            for i in range(5)
        ]

        first = client.get("/nudges?limit=2").json()
        second = client.get("/nudges", params={"limit": 2, "cursor": first["next_cursor"]}).json()
        third = client.get("/nudges", params={"limit": 2, "cursor": second["next_cursor"]}).json()

        listed = [n["id"] for page in (first, second, third) for n in page["nudges"]]
        assert listed == list(reversed(ids))
        assert third["next_cursor"] is None

    def test_cursor_breaks_ties_on_the_same_moment(self, client: TestClient, db: Session):
        make_user(db)
        moment = datetime(2026, 12, 1, tzinfo=UTC)
        ids = {_make_nudge(db, created_at=moment) for _ in range(3)}

        first = client.get("/nudges?limit=2").json()
        second = client.get("/nudges", params={"limit": 2, "cursor": first["next_cursor"]}).json()

        listed = [n["id"] for n in first["nudges"] + second["nudges"]]
        assert set(listed) == ids and len(listed) == 3

    def test_bad_cursor(self, client: TestClient, db: Session):
        make_user(db)
        assert client.get("/nudges?cursor=nonsense").status_code == 422

    def test_dismissed_leave_the_list(self, client: TestClient, db: Session):
        make_user(db)
        _make_nudge(db, is_dismissed=True)
        kept = _make_nudge(db)
        assert [n["id"] for n in client.get("/nudges").json()["nudges"]] == [kept]

    def test_only_the_users_own(self, client: TestClient, db: Session):
        make_user(db)
        make_user(db, TEST_USER_ID_2)
        _make_nudge(db, user_id=TEST_USER_ID_2)
        assert client.get("/nudges").json()["nudges"] == []

    def test_needs_access(self, client: TestClient, db: Session):
        make_user(db, subscribed=False)
        assert client.get("/nudges").status_code == 402


class TestUnread:
    def test_counts_each_kind(self, client: TestClient, db: Session):
        make_user(db)
        _make_nudge(db)
        _make_nudge(db)
        _make_nudge(db, trigger_type="receipt_processed")
        _make_nudge(db, is_opened=True)
        _make_nudge(db, is_dismissed=True)
        # Kept for after quiet hours: in the list, and unread.
        _make_nudge(db, trigger_type="receipt_received", delivered_at=None)

        assert client.get("/nudges/unread").json() == {"nudges": 2, "updates": 2}


class TestMarkAllRead:
    def test_marks_one_kind(self, client: TestClient, db: Session):
        make_user(db)
        _make_nudge(db)
        _make_nudge(db, trigger_type="statement_failed")

        assert client.post("/nudges/mark-all-read?kind=nudge").status_code == 204
        assert client.get("/nudges/unread").json() == {"nudges": 0, "updates": 1}

    def test_marks_both(self, client: TestClient, db: Session):
        make_user(db)
        _make_nudge(db)
        _make_nudge(db, trigger_type="statement_failed")

        client.post("/nudges/mark-all-read")
        assert client.get("/nudges/unread").json() == {"nudges": 0, "updates": 0}

    def test_queued_ones_still_wait_for_their_push(self, client: TestClient, db: Session):
        from app.models.nudge import Nudge

        make_user(db)
        queued = _make_nudge(db, delivered_at=None)
        client.post("/nudges/mark-all-read")
        db.expire_all()
        assert db.get(Nudge, queued).delivered_at is None


class TestOneNudge:
    def test_get(self, client: TestClient, db: Session):
        make_user(db)
        nid = _make_nudge(db)
        assert client.get(f"/nudges/{nid}").json()["id"] == nid

    def test_get_not_found(self, client: TestClient, db: Session):
        make_user(db)
        assert client.get(f"/nudges/{uuid.uuid4()}").status_code == 404

    def test_someone_elses_is_not_found(self, client: TestClient, db: Session):
        make_user(db)
        make_user(db, TEST_USER_ID_2)
        nid = _make_nudge(db, user_id=TEST_USER_ID_2)
        assert client.post(f"/nudges/{nid}/open").status_code == 404

    def test_open(self, client: TestClient, db: Session):
        make_user(db)
        nid = _make_nudge(db, delivered_at=None)
        body = client.post(f"/nudges/{nid}/open").json()
        assert body["is_opened"] is True
        # Seen in the app: nothing left to push after quiet hours.
        assert body["delivered_at"] is not None

    def test_dismiss(self, client: TestClient, db: Session):
        make_user(db)
        nid = _make_nudge(db)
        body = client.post(f"/nudges/{nid}/dismiss").json()
        assert body["is_dismissed"] is True
        assert body["is_opened"] is True

    def test_delete(self, client: TestClient, db: Session):
        make_user(db)
        nid = _make_nudge(db)
        assert client.delete(f"/nudges/{nid}").status_code == 204
        assert client.get(f"/nudges/{nid}").status_code == 404


class TestSettings:
    def test_defaults(self, client: TestClient, db: Session):
        make_user(db)
        assert client.get("/nudges/settings").json() == {
            "enabled": True,
            "updates_push": True,
            "transactions_push": True,
            "quiet_hours_start": "23:00",
            "quiet_hours_end": "07:00",
            "fatigue_limit": 5,
            "language": "pidgin",
        }

    def test_update_keeps_the_rest(self, client: TestClient, db: Session):
        make_user(db)
        resp = client.patch("/nudges/settings", json={"updates_push": False, "language": "formal"})
        assert resp.status_code == 200
        body = client.get("/nudges/settings").json()
        assert body["updates_push"] is False
        assert body["language"] == "formal"
        assert body["enabled"] is True

    def test_rejects_unknown_voice(self, client: TestClient, db: Session):
        make_user(db)
        assert client.patch("/nudges/settings", json={"language": "yoruba"}).status_code == 422

    def test_rejects_bad_time(self, client: TestClient, db: Session):
        make_user(db)
        resp = client.patch("/nudges/settings", json={"quiet_hours_start": "25:00"})
        assert resp.status_code == 422


class TestDevices:
    def _devices(self, db: Session):
        from app.models.push_device import PushDevice

        db.expire_all()
        return db.query(PushDevice).all()

    def test_register(self, client: TestClient, db: Session):
        make_user(db)
        resp = client.put(
            "/devices",
            json={"token": TOKEN, "platform": "android", "time_zone": "Europe/London"},
        )
        assert resp.status_code == 204
        [device] = self._devices(db)
        assert device.hide_amounts is False
        assert (device.user_id, device.platform, device.time_zone) == (
            TEST_USER_ID,
            "android",
            "Europe/London",
        )

    def test_register_again_updates_it(self, client: TestClient, db: Session):
        make_user(db)
        client.put("/devices", json={"token": TOKEN, "platform": "ios"})
        client.put(
            "/devices",
            json={
                "token": TOKEN,
                "platform": "ios",
                "time_zone": "America/New_York",
                "hide_amounts": True,
            },
        )
        [device] = self._devices(db)
        assert (device.time_zone, device.hide_amounts) == ("America/New_York", True)

    def test_a_token_moves_to_whoever_signs_in(self, client: TestClient, db: Session):
        from app.models.push_device import PushDevice

        make_user(db)
        make_user(db, TEST_USER_ID_2)
        db.add(PushDevice(token=TOKEN, user_id=TEST_USER_ID_2, platform="android"))
        db.commit()

        client.put("/devices", json={"token": TOKEN, "platform": "android"})

        [device] = self._devices(db)
        assert device.user_id == TEST_USER_ID

    def test_unknown_time_zone(self, client: TestClient, db: Session):
        make_user(db)
        resp = client.put(
            "/devices", json={"token": TOKEN, "platform": "ios", "time_zone": "Mars/Olympus"}
        )
        assert resp.status_code == 422

    def test_unregister(self, client: TestClient, db: Session):
        make_user(db)
        client.put("/devices", json={"token": TOKEN, "platform": "ios"})
        assert client.delete(f"/devices/{TOKEN}").status_code == 204
        assert self._devices(db) == []

    def test_cant_unregister_someone_elses(self, client: TestClient, db: Session):
        from app.models.push_device import PushDevice

        make_user(db)
        make_user(db, TEST_USER_ID_2)
        db.add(PushDevice(token=TOKEN, user_id=TEST_USER_ID_2, platform="android"))
        db.commit()

        client.delete(f"/devices/{TOKEN}")
        assert len(self._devices(db)) == 1

    def test_without_access(self, client: TestClient, db: Session):
        # A lapsed user still registers at sign-in and leaves at sign-out.
        make_user(db, subscribed=False)
        assert client.put("/devices", json={"token": TOKEN, "platform": "ios"}).status_code == 204
        assert client.delete(f"/devices/{TOKEN}").status_code == 204
