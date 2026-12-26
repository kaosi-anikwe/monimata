# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Two people in one plan, day to day: what each hears of, who did what, and a
joint account's alerts from both of them."""

from __future__ import annotations

import sys
from collections.abc import Generator
from datetime import UTC, datetime, timedelta
from typing import Any
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.ai_key import AiKey
from app.models.bank_account import BankAccount
from app.models.held_alert import HeldAlert
from app.models.push_device import PushDevice
from app.models.sent_push import SentPush
from app.models.streak_day import StreakDay
from app.models.transaction import Transaction
from app.models.user import User
from app.models.waiting_push import WaitingPush
from app.services import ai_filing, transaction_push
from app.services.held_alerts import release
from app.services.transaction_push import tell_members, withdraw_sent
from tests.conftest import (
    PLAN_URL,
    TEST_PLAN_ID,
    make_account,
    make_category,
    make_group,
    make_transaction,
    signed_by,
)
from tests.test_alerts import SECRET, _opay
from tests.test_together import ADA, BOLA, _as, _join, _person

AWAKE = {"quiet_hours_start": "00:00", "quiet_hours_end": "00:00"}
ASLEEP = {"quiet_hours_start": "00:00", "quiet_hours_end": "23:59"}


@pytest.fixture()
def sent() -> Generator[list[dict[str, Any]], None, None]:
    """Every message Expo was sent."""
    messages: list[dict[str, Any]] = []

    def send(batch: list[dict[str, Any]]) -> list[str]:
        messages.extend(batch)
        return []

    with patch("app.services.push_service.send_push_notifications", side_effect=send):
        yield messages


@pytest.fixture()
def home(client: TestClient, db: Session) -> TestClient:
    """Ada's plan, which Bola is in too, each with a phone. What the routes
    leave to the worker to withdraw is withdrawn at once. Requests are Ada's
    until ``_as`` says otherwise."""
    _person(db, "Ada", ADA, pays=True)
    _person(db, "Bola", BOLA)
    _join(db, BOLA)
    db.add(PushDevice(token="ada", user_id=ADA, platform="android"))
    db.add(PushDevice(token="bola", user_id=BOLA, platform="ios"))
    _hours(db, ADA, AWAKE)
    _hours(db, BOLA, AWAKE)
    _as(ADA)
    sys.modules["app.worker.tasks"].withdraw_pushes.delay.side_effect = lambda ids: withdraw_sent(
        db, ids
    )
    return client


@pytest.fixture()
def food(db: Session, home: TestClient) -> str:
    return make_category(db, make_group(db), name="Groceries", kind="groceries")


@pytest.fixture()
def account(db: Session, home: TestClient) -> str:
    return make_account(db)


def _hours(db: Session, user_id: str, hours: dict[str, str]) -> None:
    user = db.get(User, user_id)
    assert user is not None
    user.nudge_settings = {**(user.nudge_settings or {}), **hours}
    db.commit()


def _spent(db: Session, account: str, amount: int = -5_000_000, **kw: Any) -> str:
    """Money out with no category, and both told of it."""
    tx_id = make_transaction(
        db,
        TEST_PLAN_ID,
        account,
        amount=amount,
        tx_type="debit" if amount < 0 else "credit",
        narration="TRF TO MAMA CASS",
        source="bank_alert",
        **kw,
    )
    tell_members(db, [_tx(db, tx_id)])
    return tx_id


def _tx(db: Session, tx_id: str) -> Transaction:
    db.expire_all()
    tx = db.get(Transaction, tx_id)
    assert tx is not None
    return tx


def _withdrawn(sent: list[dict[str, Any]]) -> dict[str, list[str]]:
    return {m["to"]: m["data"]["tags"] for m in sent if m["data"]["kind"] == "withdraw"}


class TestWhoHears:
    def test_both_and_each_phone_can_take_it_off_again(self, db: Session, sent: list, account: str):
        tx = _spent(db, account)
        pushes = {m["to"]: m for m in sent}
        assert set(pushes) == {"ada", "bola"}
        assert {p["data"]["tag"] for p in pushes.values()} == {f"transaction-{tx}"}
        assert {p["data"]["user_id"] for p in pushes.values()} == {ADA, BOLA}

    def test_each_by_their_own_settings(self, db: Session, sent: list, account: str):
        _hours(db, BOLA, {"transactions_push": False})  # type: ignore[dict-item]
        _spent(db, account)
        assert [m["to"] for m in sent] == ["ada"]


class TestWithdrawing:
    def test_one_confirms_and_it_leaves_every_phone(
        self, home: TestClient, db: Session, sent: list, account: str, food: str
    ):
        first, second = _spent(db, account), _spent(db, account, -1_000_000)
        sent.clear()
        _as(BOLA)
        resp = home.post(
            f"{PLAN_URL}/review/categorise",
            json={"transaction_ids": [first], "category_id": food},
        )
        assert resp.status_code == 200, resp.text
        assert _withdrawn(sent) == {
            "ada": [f"transaction-{first}"],
            "bola": [f"transaction-{first}"],
        }
        # It shows nothing, and an iPhone only takes it when it isn't urgent.
        for message in sent:
            assert not {"title", "body", "sound"} & set(message)
            assert message["priority"] == "normal"
        assert {m["to"]: m.get("contentAvailable") for m in sent} == {"ada": None, "bola": True}
        assert {row.transaction_id for row in db.query(SentPush)} == {second}

    def test_once(self, db: Session, sent: list, account: str):
        tx = _spent(db, account)
        withdraw_sent(db, [tx])
        sent.clear()
        withdraw_sent(db, [tx])
        assert sent == []

    @pytest.mark.parametrize("how", ["category", "split", "transfer", "delete"])
    def test_acting_on_it_outside_review(
        self, home: TestClient, db: Session, sent: list, account: str, food: str, how: str
    ):
        tx = _spent(db, account)
        other = make_account(db, account_number="2222222222")
        more = make_category(db, make_group(db, name="More"), name="Gifts")
        sent.clear()
        url = f"{PLAN_URL}/transactions/{tx}"
        resp = {
            "category": lambda: home.patch(url, json={"category_id": food}),
            "split": lambda: home.post(
                f"{url}/split",
                json={
                    "splits": [
                        {"category_id": food, "amount": 2_000_000},
                        {"category_id": more, "amount": 3_000_000},
                    ]
                },
            ),
            "transfer": lambda: home.post(f"{url}/transfer", json={"account_id": other}),
            "delete": lambda: home.delete(url),
        }[how]()
        assert resp.status_code < 300, resp.text
        assert set(_withdrawn(sent)) == {"ada", "bola"}

    def test_a_memo_answers_nothing(self, home: TestClient, db: Session, sent: list, account: str):
        tx = _spent(db, account)
        sent.clear()
        home.patch(f"{PLAN_URL}/transactions/{tx}", json={"memo": "Party"})
        assert sent == []

    def test_both_halves_of_a_transfer(
        self, home: TestClient, db: Session, sent: list, account: str
    ):
        out = _spent(db, account)
        into = _spent(db, make_account(db, account_number="2222222222"), 5_000_000)
        sent.clear()
        resp = home.post(
            f"{PLAN_URL}/review/transfer", json={"transaction_id": out, "match_id": into}
        )
        assert resp.status_code == 200, resp.text
        assert set(_withdrawn(sent)["ada"]) == {f"transaction-{out}", f"transaction-{into}"}

    def test_the_copy_that_goes_when_two_are_the_same(
        self, home: TestClient, db: Session, sent: list, account: str
    ):
        first, second = _spent(db, account), _spent(db, account)
        _tx(db, second).possible_duplicate_of = first
        db.commit()
        sent.clear()
        resp = home.post(
            f"{PLAN_URL}/review/duplicate", json={"transaction_id": second, "same": True}
        )
        assert resp.status_code == 200, resp.text
        assert set(_withdrawn(sent)["bola"]) == {f"transaction-{first}", f"transaction-{second}"}

    def test_one_still_waiting_for_the_morning_isnt_sent(
        self, home: TestClient, db: Session, sent: list, account: str, food: str
    ):
        _hours(db, BOLA, ASLEEP)
        tx = _spent(db, account)
        assert db.query(WaitingPush).count() == 1
        home.patch(f"{PLAN_URL}/transactions/{tx}", json={"category_id": food})
        assert db.query(WaitingPush).count() == 0

    def test_old_ones_are_forgotten(self, db: Session, sent: list, account: str):
        old, new = _spent(db, account), _spent(db, account)
        db.query(SentPush).filter_by(transaction_id=old).update(
            {"created_at": datetime.now(UTC) - timedelta(days=31)}
        )
        transaction_push.purge(db)
        assert {row.transaction_id for row in db.query(SentPush)} == {new}


class TestWhoDidIt:
    def test_who_confirmed_it_and_not_once_its_undone(
        self, home: TestClient, db: Session, account: str, food: str
    ):
        tx = _spent(db, account)
        url = f"{PLAN_URL}/transactions/{tx}"
        _as(BOLA)
        done = home.post(
            f"{PLAN_URL}/review/categorise", json={"transaction_ids": [tx], "category_id": food}
        ).json()
        _as(ADA)
        seen = home.get(url).json()
        assert (seen["created_by"], seen["confirmed_by"]) == (ADA, BOLA)

        # Only whoever answered can take it back.
        undo = f"{PLAN_URL}/review/undo/{done['undo_id']}"
        assert home.post(undo).status_code == 404
        _as(BOLA)
        assert home.post(undo).status_code == 204
        assert home.get(url).json()["confirmed_by"] is None

    def test_the_last_one_to_choose(self, home: TestClient, db: Session, account: str, food: str):
        tx = _spent(db, account)
        url = f"{PLAN_URL}/transactions/{tx}"
        home.patch(url, json={"category_id": food})
        _as(BOLA)
        gifts = make_category(db, make_group(db, name="More"), name="Gifts")
        assert home.patch(url, json={"category_id": gifts}).json()["confirmed_by"] == BOLA

    def test_one_added_by_hand(self, home: TestClient, account: str, food: str):
        body = {
            "account_id": account,
            "amount": 1_000_000,
            "type": "debit",
            "narration": "Suya",
            "date": datetime.now(UTC).isoformat(),
        }
        _as(BOLA)
        url = f"{PLAN_URL}/transactions/manual"
        filed = home.post(url, json={**body, "category_id": food}).json()
        assert (filed["created_by"], filed["confirmed_by"]) == (BOLA, BOLA)
        assert home.post(url, json=body).json()["confirmed_by"] is None

    def test_the_streak_is_for_whoever_reviewed(
        self, home: TestClient, db: Session, account: str, food: str
    ):
        tx = _spent(db, account)
        _as(BOLA)
        done = home.post(
            f"{PLAN_URL}/review/categorise", json={"transaction_ids": [tx], "category_id": food}
        ).json()
        assert done["streak"] is not None
        assert {row.user_id for row in db.query(StreakDay)} == {BOLA}


def test_an_ai_key_only_sees_what_came_from_its_owner(db: Session, account: str, food: str):
    adas, bolas = _spent(db, account), _spent(db, account)
    _tx(db, bolas).created_by = BOLA
    db.add(AiKey(user_id=BOLA, provider="gemini", encrypted_key="x", filed=0))
    db.commit()
    answer = {"answers": [{"number": 1, "category": "Groceries"}]}
    with (
        patch("app.services.ai_filing.decrypt_api_key", return_value="key"),
        patch("app.services.llm.ask", return_value=answer),
    ):
        ai_filing.file_with_ai(db, BOLA, TEST_PLAN_ID, [adas, bolas])
    assert _tx(db, bolas).category_id == food
    assert _tx(db, adas).category_id is None


# ── A joint account ──────────────────────────────────────────────────────────


def _charge(balance: str = "16,100.93", time: str = "06:41 PM") -> str:
    """FirstBank's alert for a charge, which has no reference."""
    return (
        "Account: 301XXXX234\n"
        "Amount: 50.00 DR\n"
        "Narration: SMS ALERT CHARGE\n"
        f"Cleared Balance: NGN{balance} CR\n"
        f"Date/Time: 20-Dec-26 {time}\n"
    )


def _forward(client: TestClient, who: str, body: str, bank: str = "firstbanknigeria.com") -> str:
    with patch.object(settings, "BANK_ALERT_WEBHOOK_SECRET", SECRET):
        resp = client.post(
            "/webhooks/bank-alerts",
            json={
                "to": f"testuser-{who[:8]}@monimata.ng",
                "from": f"no-reply@{bank}",
                "authentication": signed_by(bank),
                "subject": "Transaction alert",
                "body": body,
            },
            headers={"X-MoniMata-Secret": SECRET},
        )
    assert resp.status_code == 200, resp.text
    return resp.json()["status"]


class TestJointAccount:
    @pytest.fixture()
    def joint(self, db: Session, home: TestClient) -> str:
        return make_account(db, bank_slug="firstbank", account_number="3010000234")

    def test_by_the_banks_reference(self, home: TestClient, db: Session):
        make_account(db, bank_slug="opay")
        alert = _opay("1,500.00", "8,500.00", "REF1")
        assert _forward(home, ADA, alert, "opay-nigeria.com") == "ok"
        assert _forward(home, BOLA, alert, "opay-nigeria.com") == "skipped"
        assert db.query(Transaction).one().created_by == ADA

    def test_without_a_reference(self, home: TestClient, db: Session, joint: str):
        assert _forward(home, BOLA, _charge()) == "ok"
        assert _forward(home, ADA, _charge()) == "skipped"
        assert db.query(Transaction).one().created_by == BOLA

    def test_two_charges_alike_are_two(self, home: TestClient, db: Session, joint: str):
        for who in (ADA, BOLA):
            _forward(home, who, _charge())
            _forward(home, who, _charge(balance="16,050.93"))
            _forward(home, who, _charge(balance="16,050.93", time="06:42 PM"))
        assert db.query(Transaction).count() == 3

    def test_without_a_balance_only_from_someone_else(
        self, home: TestClient, db: Session, joint: str
    ):
        alert = _charge().replace("Cleared Balance: NGN16,100.93 CR\n", "")
        assert [_forward(home, who, alert) for who in (ADA, ADA, BOLA)] == ["ok", "ok", "skipped"]

    def test_one_held_for_the_other_until_the_account_was_added(
        self, home: TestClient, db: Session, joint: str
    ):
        _forward(home, ADA, _charge())
        tx = db.query(Transaction).one()
        held = HeldAlert(
            user_id=BOLA,
            reason="unknown",
            bank_slug="firstbank",
            account_last4="0234",
            account_ids=[],
            type="debit",
            amount=-tx.amount,
            balance_after=tx.balance_after,
            currency="NGN",
            narration=tx.narration,
            date=tx.date,
        )
        db.add(held)
        db.commit()
        account = db.get(BankAccount, joint)
        assert account is not None
        assert release(db, [held], account, BOLA) == 0
        assert db.query(Transaction).count() == 1
        assert db.query(HeldAlert).count() == 0
