# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Deleting an account: what the auth hub has the API erase, and what comes
after it."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from typing import Any
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient
from jose import jwt
from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import Base
from app.models.ai_key import AiKey
from app.models.held_alert import HeldAlert
from app.models.nudge import Nudge
from app.models.plan import Plan, PlanMember, PlanRole
from app.models.transaction import Transaction, TransactionSplit
from app.models.user import User
from tests.conftest import (
    PLAN_URL,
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
)


@pytest.fixture(autouse=True)
def _hs256():
    with patch.object(settings, "JWT_PUBLIC_KEY", ""):
        yield


def _token(kind: str = "erase", user_id: str = TEST_USER_ID, minutes: float = 1) -> dict[str, str]:
    now = datetime.now(UTC)
    claims = {"sub": user_id, "exp": now + timedelta(minutes=minutes), "type": kind}
    return {"Authorization": f"Bearer {jwt.encode(claims, settings.SECRET_KEY, 'HS256')}"}


def _erase(client: TestClient, **token: Any) -> int:
    return client.post("/erasure", headers=_token(**token)).status_code


def _fill(db: Session, plan_id: str, user_id: str) -> None:
    """Some of everything that points at a plan's rows or at its user."""
    group = make_group(db, plan_id)
    food, fuel = (make_category(db, group, plan_id, name) for name in ("Food", "Fuel"))
    account = make_account(db, plan_id, balance=5_000_000)
    tx_id = make_transaction(db, plan_id, account, amount=-2_000_000, category_id=food)
    db.query(Transaction).filter_by(id=tx_id).update({"created_by": user_id})
    db.add(TransactionSplit(transaction_id=tx_id, category_id=fuel, amount=-1_000_000))
    make_budget_month(db, plan_id, food, "2026-12-01", assigned=1_000_000)
    db.add(Nudge(user_id=user_id, plan_id=plan_id, trigger_type="nudge", message="Hello"))
    db.add(AiKey(user_id=user_id, provider="gemini", encrypted_key="sealed"))
    db.commit()


def _join(db: Session, plan_id: str, user_id: str, days_ago: int) -> None:
    db.add(
        PlanMember(
            plan_id=plan_id,
            user_id=user_id,
            role=PlanRole.member,
            created_at=datetime.now(UTC) - timedelta(days=days_ago),
        )
    )
    db.commit()


def _role(db: Session, plan_id: str, user_id: str) -> PlanRole | None:
    db.expire_all()
    return db.scalar(
        select(PlanMember.role).where(PlanMember.plan_id == plan_id, PlanMember.user_id == user_id)
    )


class TestErase:
    def test_nothing_of_the_user_is_left(self, client: TestClient, db: Session):
        make_user(db)
        make_user(db, TEST_USER_ID_2)
        _fill(db, TEST_PLAN_ID, TEST_USER_ID)
        _fill(db, TEST_PLAN_ID_2, TEST_USER_ID_2)

        assert _erase(client) == 204
        # As the hub does next.
        db.execute(text("DELETE FROM users WHERE id = :id"), {"id": TEST_USER_ID})
        db.commit()

        for table in Base.metadata.sorted_tables:
            for column in table.columns:
                owner = {"user_id": TEST_USER_ID, "created_by": TEST_USER_ID}.get(column.name)
                if column.name == "plan_id":
                    owner = TEST_PLAN_ID
                if owner:
                    left = select(func.count()).select_from(table).where(column == owner)
                    assert db.scalar(left) == 0, f"{table.name}.{column.name}"
        assert db.get(Plan, TEST_PLAN_ID) is None
        # The other user's is all there.
        assert db.query(Transaction).filter_by(plan_id=TEST_PLAN_ID_2).count() == 1
        assert db.query(TransactionSplit).count() == 1
        assert db.query(AiKey).count() == 1

    def test_every_table_lets_a_user_go(self):
        """The hub deletes the row without knowing these tables, so a foreign
        key that would refuse it can't be added."""
        for table in Base.metadata.sorted_tables:
            for key in table.foreign_keys:
                if key.column.table.name == "users":
                    assert key.ondelete in ("CASCADE", "SET NULL"), key.parent

    def test_again_changes_nothing(self, client: TestClient, db: Session):
        make_user(db)
        assert _erase(client) == 204
        assert _erase(client) == 204
        assert _erase(client, user_id=str(uuid.uuid4())) == 204

    @pytest.mark.parametrize("token", [{"kind": "access"}, {"minutes": -1}])
    def test_only_with_the_hubs_token(self, client: TestClient, db: Session, token: dict):
        make_user(db)
        assert _erase(client, **token) == 401
        assert db.get(Plan, TEST_PLAN_ID) is not None

    def test_the_hubs_token_opens_nothing_else(self, unauth_client: TestClient, db: Session):
        make_user(db)
        assert unauth_client.get(f"{PLAN_URL}/accounts", headers=_token()).status_code == 401

    def test_without_a_token(self, client: TestClient):
        assert client.post("/erasure").status_code in (401, 403)

    def test_a_shared_plan_stays_for_the_others(self, client: TestClient, db: Session):
        third = str(uuid.uuid4())
        make_user(db)
        make_user(db, TEST_USER_ID_2)
        make_user(db, third)
        _fill(db, TEST_PLAN_ID, TEST_USER_ID)
        _join(db, TEST_PLAN_ID, third, days_ago=2)
        _join(db, TEST_PLAN_ID, TEST_USER_ID_2, days_ago=9)

        assert _erase(client) == 204

        assert _role(db, TEST_PLAN_ID, TEST_USER_ID) is None
        # The one who has been in it longest.
        assert _role(db, TEST_PLAN_ID, TEST_USER_ID_2) == PlanRole.owner
        assert _role(db, TEST_PLAN_ID, third) == PlanRole.member
        assert db.query(Transaction).filter_by(plan_id=TEST_PLAN_ID).count() == 1

    def test_a_member_leaves_the_owner_in_place(self, client: TestClient, db: Session):
        make_user(db)
        make_user(db, TEST_USER_ID_2)
        _join(db, TEST_PLAN_ID_2, TEST_USER_ID, days_ago=30)
        assert _erase(client) == 204
        assert _role(db, TEST_PLAN_ID_2, TEST_USER_ID) is None
        assert _role(db, TEST_PLAN_ID_2, TEST_USER_ID_2) == PlanRole.owner


class TestAfterwards:
    def test_an_alert_to_a_deleted_address_ends_quietly(
        self, client: TestClient, db: Session, app_log: pytest.LogCaptureFixture
    ):
        with (
            patch.object(settings, "BANK_ALERT_WEBHOOK_SECRET", "s3cret"),
            patch("sentry_sdk.capture_message") as message,
            patch("sentry_sdk.capture_exception") as exception,
        ):
            app_log.set_level("DEBUG")
            resp = client.post(
                "/webhooks/bank-alerts",
                json={
                    "to": "adabello@monimata.ng",
                    "from": "ada.b@example.com",
                    "subject": "Debit",
                    "body": "From: alerts@gtbank.com\nYou were debited",
                },
                headers={"X-MoniMata-Secret": "s3cret"},
            )
        assert resp.status_code == 200
        assert resp.json() == {"status": "skipped", "reason": "user_not_found"}
        assert db.query(HeldAlert).count() == 0
        message.assert_not_called()
        exception.assert_not_called()
        assert [r for r in app_log.records if r.levelname in ("WARNING", "ERROR")] == []
        assert "adabello" not in app_log.text
        assert "ada.b" not in app_log.text

    def test_another_phone_of_theirs_cant_come_back(self, client: TestClient, db: Session):
        assert db.get(User, TEST_USER_ID) is None
        phone = {
            "token": "ExponentPushToken[x]",
            "platform": "android",
            "time_zone": "Africa/Lagos",
        }
        assert client.put("/devices", json=phone).status_code == 401
