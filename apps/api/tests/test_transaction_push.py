# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""The push for each Transaction that arrives without the user."""

from __future__ import annotations

from collections.abc import Generator
from datetime import UTC, date, datetime, timedelta
from typing import Any
from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core import clock
from app.core.security import encrypt_pii
from app.models.ai_key import AiKey
from app.models.bank_account import BankAccount
from app.models.nudge import Nudge
from app.models.plan import PlanMember
from app.models.push_device import PushDevice
from app.models.recurring_rule import RecurringRule
from app.models.transaction import Transaction, TransactionSplit
from app.models.user import User
from app.models.waiting_push import WaitingPush
from app.services import transfers
from app.services.categorization import file_transactions
from app.services.passes import ConfirmPass
from app.services.recurring import generate_due_transactions
from app.services.transaction_push import deliver_waiting, tell
from app.worker import tasks as worker
from tests.conftest import (
    TEST_PLAN_ID,
    TEST_USER_ID,
    TEST_USER_ID_2,
    make_account,
    make_budget_month,
    make_category,
    make_group,
    make_transaction,
    make_user,
    subscribe,
)
from tests.test_alerts import _opay, _send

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
def user(db: Session) -> User:
    make_user(db)
    user = db.get(User, TEST_USER_ID)
    assert user is not None
    _settings(db, user, language="formal", **AWAKE)
    _phone(db, TEST_USER_ID, "phone")
    return user


@pytest.fixture()
def groceries(db: Session, user: User) -> str:
    category = make_category(db, make_group(db), name="Groceries", kind="groceries")
    make_budget_month(
        db, TEST_PLAN_ID, category, clock.current_month().strftime("%Y-%m"), assigned=40_000_000
    )
    return category


@pytest.fixture()
def bank(db: Session, user: User) -> str:
    return _account(db, "GTBank")


def _settings(db: Session, user: User, **settings: Any) -> None:
    user.nudge_settings = {**(user.nudge_settings or {}), **settings}
    db.commit()


def _phone(
    db: Session,
    user_id: str,
    token: str,
    *,
    hide_amounts: bool = False,
    platform: str = "android",
) -> None:
    db.add(PushDevice(token=token, user_id=user_id, platform=platform, hide_amounts=hide_amounts))
    db.commit()
    db.expire_all()


def _account(db: Session, name: str, **kw: Any) -> str:
    account_id = make_account(db, **kw)
    account = db.get(BankAccount, account_id)
    assert account is not None
    account.alias = name
    db.commit()
    return account_id


def _tx(
    db: Session, account_id: str, amount: int, narration: str, *, filed: bool = True, **kw: Any
) -> Transaction:
    tx = db.get(
        Transaction,
        make_transaction(
            db,
            TEST_PLAN_ID,
            account_id,
            amount=amount,
            tx_type="debit" if amount < 0 else "credit",
            narration=narration,
            **{"source": "bank_alert", **kw},
        ),
    )
    assert tx is not None
    if filed:
        file_transactions(db, [tx])
    db.commit()
    return tx


def _said(message: dict[str, Any]) -> tuple[str, str]:
    return message["title"], message["body"]


# ── What it says ─────────────────────────────────────────────────────────────


class TestWhatItSays:
    def test_a_prediction_asks(
        self, db: Session, sent: list, bank: str, groceries: str, user: User
    ):
        tx = _tx(db, bank, -5_000_000, "POS SHOPRITE LEKKI")
        tell(db, TEST_USER_ID, [tx])
        [push] = sent
        assert _said(push) == (
            "₦5,000.00 at Shoprite",
            "Groceries? ₦35,000.00 left this month.",
        )
        assert push["to"] == "phone"
        assert push["channelId"] == "transactions"
        assert push["categoryId"] == "tx_confirm"
        assert push["threadId"] == f"account-{bank}"
        assert push["data"] == {
            "kind": "transaction",
            "tag": f"transaction-{tx.id}",
            "user_id": TEST_USER_ID,
            "plan_id": TEST_PLAN_ID,
            "screen": "transaction",
            "transaction_id": tx.id,
            "account_id": bank,
            "category_id": groceries,
        }
        # The Transactions tab has it already.
        assert db.query(Nudge).count() == 0

    def test_in_pidgin(self, db: Session, sent: list, bank: str, groceries: str, user: User):
        _settings(db, user, language="pidgin")
        tell(db, TEST_USER_ID, [_tx(db, bank, -5_000_000, "POS SHOPRITE LEKKI")])
        assert sent[0]["body"] == "Groceries? ₦35,000.00 remain this month."

    def test_overspent(self, db: Session, sent: list, bank: str, groceries: str):
        tell(db, TEST_USER_ID, [_tx(db, bank, -42_500_000, "POS SHOPRITE LEKKI")])
        assert sent[0]["body"] == "Groceries? It's ₦2,500.00 over this month."

    def test_without_amounts_only_on_the_phone_that_hides_them(
        self, db: Session, sent: list, bank: str, groceries: str
    ):
        _phone(db, TEST_USER_ID, "in public", hide_amounts=True)
        tell(db, TEST_USER_ID, [_tx(db, bank, -5_000_000, "POS SHOPRITE LEKKI")])
        said = {m["to"]: _said(m) for m in sent}
        assert said["phone"][0] == "₦5,000.00 at Shoprite"
        assert said["in public"] == ("Spent at Shoprite", "Groceries?")

    def test_the_users_rule_can_only_be_changed(
        self, db: Session, sent: list, bank: str, groceries: str
    ):
        for _ in range(3):
            past = _tx(db, bank, -1_000_000, "TRF TO ADA OBI", filed=False)
            past.category_id, past.categorization_source = groceries, "manual"
            past.confirmed_at = datetime.now(UTC)
            db.commit()
        from app.services.categorization import refresh_rules

        refresh_rules(db, TEST_PLAN_ID, [past.merchant])
        tx = _tx(db, bank, -5_000_000, "TRF TO ADA OBI")
        assert tx.categorization_source == "exact_match"
        tell(db, TEST_USER_ID, [tx])
        title, body = _said(sent[0])
        assert title.startswith("₦5,000.00 to ") and "ada obi" in title.lower()
        assert body == "Groceries. ₦32,000.00 left this month."
        assert sent[0]["categoryId"] == "tx_change"

    def test_no_category(self, db: Session, sent: list, bank: str, groceries: str):
        tell(db, TEST_USER_ID, [_tx(db, bank, -5_000_000, "TRF TO ADA OBI")])
        assert sent[0]["body"] == "Which category is this?"
        assert sent[0]["categoryId"] == "tx_choose"
        assert sent[0]["data"]["category_id"] is None

    def test_income_is_ready_to_assign(self, db: Session, sent: list, bank: str, user: User):
        _phone(db, TEST_USER_ID, "in public", hide_amounts=True)
        tell(db, TEST_USER_ID, [_tx(db, bank, 90_000_000, "TRF FROM ACME LTD")])
        said = {m["to"]: _said(m) for m in sent}
        assert said["phone"][0].startswith("₦90,000.00 from ")
        assert said["phone"][1] == "You have ₦90,000.00 ready to assign."
        assert said["in public"][1] == "It's in Ready to Assign."
        assert {m["categoryId"] for m in sent} == {"tx_assign"}

    def test_income_that_only_covers_what_was_assigned(
        self, db: Session, sent: list, bank: str, groceries: str
    ):
        tell(db, TEST_USER_ID, [_tx(db, bank, 10_000_000, "TRF FROM ACME LTD")])
        assert sent[0]["body"] == "It's in Ready to Assign."
        assert "categoryId" not in sent[0]

    def test_a_possible_refund_opens_review(
        self, db: Session, sent: list, bank: str, groceries: str
    ):
        _tx(db, bank, -5_000_000, "TRF TO ADA OBI")
        tx = _tx(db, bank, 2_000_000, "TRF FROM ADA OBI")
        tell(db, TEST_USER_ID, [tx])
        assert sent[0]["body"] == "Is this income or a refund?"
        assert (sent[0]["data"]["screen"], sent[0]["data"]["transaction_id"]) == ("review", tx.id)
        assert "categoryId" not in sent[0]

    def test_a_reversal_can_be_confirmed(self, db: Session, sent: list, bank: str, groceries: str):
        _tx(db, bank, -5_000_000, "POS SHOPRITE LEKKI")
        tell(db, TEST_USER_ID, [_tx(db, bank, 5_000_000, "RVSL POS SHOPRITE LEKKI")])
        assert sent[0]["body"] == "A refund to Groceries?"
        assert sent[0]["categoryId"] == "tx_confirm"

    def test_both_halves_of_a_possible_transfer_open_the_same_card(
        self, db: Session, sent: list, bank: str, user: User
    ):
        opay = _account(db, "OPay")
        out = _tx(db, bank, -50_000_000, "TRF TO TUNDE")
        into = _tx(db, opay, 50_000_000, "TRF FROM TUNDE")
        tell(db, TEST_USER_ID, [out, into])
        assert [m["body"] for m in sent] == ["Did this move between your accounts?"] * 2
        assert [m["data"]["screen"] for m in sent] == ["review"] * 2
        assert [m["data"]["transaction_id"] for m in sent] == [out.id] * 2
        # Each is stacked with its own account's.
        assert [m["threadId"] for m in sent] == [f"account-{bank}", f"account-{opay}"]

    def test_a_transfer_says_where_the_money_went(
        self, db: Session, sent: list, bank: str, user: User
    ):
        opay = _account(db, "OPay")
        out = _tx(db, bank, -50_000_000, "TRF TO TUNDE")
        into = _tx(db, opay, 50_000_000, "TRF FROM TUNDE")
        target = db.get(BankAccount, opay)
        assert target is not None
        transfers.mark(db, out, target, into, TEST_USER_ID)
        db.commit()
        tell(db, TEST_USER_ID, [out, into])
        assert [_said(m) for m in sent] == [("₦50,000.00 moved to OPay", "From GTBank.")] * 2
        assert all("categoryId" not in m for m in sent)

    def test_a_possible_duplicate_opens_review(
        self, db: Session, sent: list, bank: str, groceries: str
    ):
        first = _tx(db, bank, -5_000_000, "POS SHOPRITE LEKKI")
        tx = _tx(db, bank, -5_000_000, "POS SHOPRITE LEKKI")
        tx.possible_duplicate_of = first.id
        db.commit()
        tell(db, TEST_USER_ID, [tx])
        assert sent[0]["body"] == "Is this the same as one you already have?"
        assert sent[0]["data"]["screen"] == "review"

    @pytest.mark.parametrize(
        ("narration", "title"),
        [
            ("SMS ALERT CHARGES", "₦50.00 bank charge"),
            ("ATM WITHDRAWAL IKEJA", "₦50.00 withdrawn"),
        ],
    )
    def test_the_banks_own_words(
        self, db: Session, sent: list, bank: str, user: User, narration: str, title: str
    ):
        tell(db, TEST_USER_ID, [_tx(db, bank, -50_000, narration)])
        assert sent[0]["title"] == title

    def test_a_split(self, db: Session, sent: list, bank: str, groceries: str):
        tx = _tx(db, bank, -5_000_000, "Rent", source="manual", filed=False)
        tx.is_split = True
        tx.splits = [
            TransactionSplit(category_id=groceries, amount=2_000_000),
            TransactionSplit(category_id=groceries, amount=3_000_000),
        ]
        db.commit()
        tell(db, TEST_USER_ID, [tx])
        assert _said(sent[0]) == ("₦5,000.00 for Rent", "Split between 2 categories.")

    def test_history_is_not_news(self, db: Session, sent: list, user: User):
        account = make_account(db, start_date=clock.today())
        tx = _tx(
            db, account, -5_000_000, "POS SHOPRITE", date=datetime.now(UTC) - timedelta(days=3)
        )
        tell(db, TEST_USER_ID, [tx])
        assert sent == []

    def test_the_switch(self, db: Session, sent: list, bank: str, user: User):
        _settings(db, user, transactions_push=False)
        tx = _tx(db, bank, -5_000_000, "POS SHOPRITE")
        tell(db, TEST_USER_ID, [tx])
        _settings(db, user, **ASLEEP)
        tell(db, TEST_USER_ID, [tx])
        assert sent == []
        assert db.query(WaitingPush).count() == 0


# ── Quiet hours ──────────────────────────────────────────────────────────────


class TestQuietHours:
    def test_one_gets_its_own_push_in_the_morning(
        self, db: Session, sent: list, bank: str, groceries: str, user: User
    ):
        _settings(db, user, **ASLEEP)
        tx = _tx(db, bank, -5_000_000, "POS SHOPRITE LEKKI")
        tell(db, TEST_USER_ID, [tx])
        # Told twice, it still waits once.
        tell(db, TEST_USER_ID, [tx])
        deliver_waiting(db)
        assert sent == []

        _settings(db, user, **AWAKE)
        deliver_waiting(db)
        deliver_waiting(db)
        assert [_said(m) for m in sent] == [
            ("₦5,000.00 at Shoprite", "Groceries? ₦35,000.00 left this month.")
        ]

    def _overnight(self, db: Session, user: User, txs: list[Transaction], **hours: str) -> None:
        _settings(db, user, **ASLEEP)
        tell(db, TEST_USER_ID, txs)
        _settings(db, user, **(hours or AWAKE))
        with patch("app.services.transaction_push._quiet", return_value=False):
            deliver_waiting(db)

    def test_several_make_one(self, db: Session, sent: list, bank: str, groceries: str, user: User):
        txs = [
            _tx(db, bank, -5_000_000, "POS SHOPRITE LEKKI"),
            _tx(db, bank, -5_000_000, "TRF TO ADA OBI"),
            _tx(db, bank, 5_000_000, "TRF FROM ACME LTD"),
        ]
        self._overnight(db, user, txs, quiet_hours_start="23:00", quiet_hours_end="07:00")
        [push] = sent
        assert _said(push) == ("3 transactions came in overnight", "2 to review.")
        assert push["data"]["screen"] == "review"
        assert db.query(WaitingPush).count() == 0

    def test_quiet_in_the_day_with_nothing_to_review(
        self, db: Session, sent: list, bank: str, user: User
    ):
        txs = [_tx(db, bank, 5_000_000, f"TRF FROM ACME {n}") for n in "AB"]
        self._overnight(db, user, txs, quiet_hours_start="13:00", quiet_hours_end="15:00")
        assert _said(sent[0]) == (
            "2 transactions came in during your quiet hours",
            "All filed. Nothing to review.",
        )
        assert sent[0]["data"]["screen"] == "transactions"

    def test_one_that_is_gone_by_morning(
        self, db: Session, sent: list, bank: str, groceries: str, user: User
    ):
        _settings(db, user, **ASLEEP)
        tx = _tx(db, bank, -5_000_000, "POS SHOPRITE LEKKI")
        tell(db, TEST_USER_ID, [tx])
        db.query(Transaction).delete()
        db.commit()
        db.expire_all()
        _settings(db, user, **AWAKE)
        deliver_waiting(db)
        assert sent == []

    def test_a_plan_that_locked_by_morning(
        self, db: Session, sent: list, bank: str, groceries: str, user: User
    ):
        _settings(db, user, **ASLEEP)
        tell(db, TEST_USER_ID, [_tx(db, bank, -5_000_000, "POS SHOPRITE LEKKI")])
        subscribe(db, TEST_USER_ID, days=-1)
        _settings(db, user, **AWAKE)
        deliver_waiting(db)
        assert sent == []
        assert db.query(WaitingPush).count() == 0


def test_a_locked_plan_sends_none(db: Session, sent: list, bank: str, groceries: str):
    tx = _tx(db, bank, -5_000_000, "POS SHOPRITE LEKKI")
    subscribe(db, TEST_USER_ID, days=-1)
    tell(db, TEST_USER_ID, [tx])
    assert sent == []
    assert db.query(WaitingPush).count() == 0


# ── What sends it ────────────────────────────────────────────────────────────


class TestAlerts:
    """The webhook leaves filing and the push to one task."""

    def _alert(self, client: TestClient, ref: str = "REF1") -> MagicMock:
        task = MagicMock()
        with patch("app.worker.tasks.categorize_transactions", task, create=True):
            assert _send(client, _opay("1,500.00", "8,500.00", ref))["status"] == "ok"
        return task

    def test_an_alert_is_filed_then_pushed(
        self, client: TestClient, db: Session, sent: list, user: User
    ):
        make_account(db, bank_slug="opay")
        task = self._alert(client)
        tx = db.query(Transaction).one()
        task.delay.assert_called_once_with([tx.id], push=True)
        assert sent == []

    def test_a_repeat_the_user_was_told_about_is_not_pushed_again(
        self, client: TestClient, db: Session, sent: list, user: User
    ):
        account = make_account(db, bank_slug="opay")
        tx = _tx(
            db,
            account,
            -1_500_000,
            "Rita",
            source="manual",
            filed=False,
            date=datetime(2026, 12, 20, 0, 0, tzinfo=UTC),
        )
        tx.from_repeat = True
        db.commit()
        task = self._alert(client)
        task.delay.assert_called_once_with([tx.id], push=False)


class TestTask:
    def _run(self, db: Session, task: Any, *args: Any, **kw: Any) -> MagicMock:
        with (
            patch.object(worker, "SessionLocal", return_value=db),
            patch.object(worker.file_with_ai, "delay") as ai,
            patch.object(db, "close"),
            # The test's own data isn't committed, so a rollback would take it too.
            patch.object(db, "rollback"),
        ):
            task(*args, **kw)
        return ai

    def test_it_says_where_it_was_filed(self, db: Session, sent: list, bank: str, groceries: str):
        tx = _tx(db, bank, -5_000_000, "POS SHOPRITE LEKKI", filed=False)
        self._run(db, worker.categorize_transactions, [tx.id], push=True)
        assert sent[0]["body"].startswith("Groceries?")

    def test_nobody_is_told_unless_asked_to(
        self, db: Session, sent: list, bank: str, groceries: str
    ):
        tx = _tx(db, bank, -5_000_000, "POS SHOPRITE LEKKI", filed=False)
        self._run(db, worker.categorize_transactions, [tx.id])
        assert sent == []

    def test_a_failure_to_file_it_still_pushes(
        self, db: Session, sent: list, bank: str, groceries: str
    ):
        tx = _tx(db, bank, -5_000_000, "POS SHOPRITE LEKKI", filed=False)
        with patch("app.services.categorization.file_transactions", side_effect=RuntimeError):
            self._run(db, worker.categorize_transactions, [tx.id], push=True)
        assert sent[0]["body"] == "Which category is this?"

    def _ai_key(self, db: Session) -> None:
        db.add(AiKey(user_id=TEST_USER_ID, provider="gemini", encrypted_key="x", filed=0))
        db.commit()

    def test_with_an_ai_key_the_push_waits_for_its_answer(
        self, db: Session, sent: list, bank: str, groceries: str
    ):
        self._ai_key(db)
        tx = _tx(db, bank, -5_000_000, "TRF TO ADA OBI", filed=False)
        ai = self._run(db, worker.categorize_transactions, [tx.id], push=True)
        assert sent == []
        ai.assert_called_once_with(TEST_USER_ID, TEST_PLAN_ID, [tx.id], push=True, asked_by=None)

        with (
            patch("app.services.ai_filing.decrypt_api_key", return_value="key"),
            patch(
                "app.services.llm.ask",
                return_value={"answers": [{"number": 1, "category": "Groceries"}]},
            ),
        ):
            self._run(
                db,
                worker.file_with_ai,
                TEST_USER_ID,
                TEST_PLAN_ID,
                [tx.id],
                push=True,
            )
        assert [m["body"] for m in sent] == ["Groceries? ₦35,000.00 left this month."]

    def test_without_a_key_it_does_not_wait(
        self, db: Session, sent: list, bank: str, groceries: str
    ):
        tx = _tx(db, bank, -5_000_000, "TRF TO ADA OBI", filed=False)
        ai = self._run(db, worker.categorize_transactions, [tx.id], push=True)
        ai.assert_not_called()
        assert [m["body"] for m in sent] == ["Which category is this?"]


class TestRepeats:
    def _repeat(self, db: Session, account: str, category: str) -> RecurringRule:
        tx = _tx(
            db,
            account,
            -5_000_000,
            "Rent",
            source="manual",
            filed=False,
            category_id=category,
            date=clock.day_start(date(2026, 5, 1)),
        )
        tx.confirmed_at = datetime.now(UTC)
        rule = RecurringRule(
            plan_id=TEST_PLAN_ID,
            frequency="monthly",
            starts_on=date(2026, 5, 1),
            next_due=date(2026, 6, 1),
        )
        db.add(rule)
        db.flush()
        tx.recurrence_id = rule.id
        db.commit()
        return rule

    def test_every_member_hears_of_one_added_for_them(
        self, db: Session, sent: list, bank: str, groceries: str
    ):
        from app.models.plan import PlanMember, PlanRole

        make_user(db, TEST_USER_ID_2)
        db.add(PlanMember(plan_id=TEST_PLAN_ID, user_id=TEST_USER_ID_2, role=PlanRole.member))
        other = db.get(User, TEST_USER_ID_2)
        assert other is not None
        _settings(db, other, **AWAKE)
        _phone(db, TEST_USER_ID_2, "partner")
        self._repeat(db, bank, groceries)
        generate_due_transactions(db, date(2026, 6, 1))
        # In either order, and each in its person's own language.
        by_phone = {m["to"]: m for m in sent}
        assert len(sent) == 2 and set(by_phone) == {"partner", "phone"}
        mine = by_phone["phone"]
        assert mine["title"] == "₦5,000.00 for Rent"
        assert mine["body"].startswith("It repeats, so we added it. Groceries.")
        assert mine["categoryId"] == "tx_change"

    def test_not_of_one_the_bank_had_reported(
        self, db: Session, sent: list, bank: str, groceries: str
    ):
        self._repeat(db, bank, groceries)
        _tx(
            db,
            bank,
            -5_000_000,
            "TRF TO LANDLORD",
            date=clock.day_start(date(2026, 6, 1)) + timedelta(hours=9),
        )
        assert generate_due_transactions(db, date(2026, 6, 1)) == 1
        assert sent == []


# ── Confirm on an iPhone, with the app closed ────────────────────────────────


class TestConfirmPass:
    @pytest.fixture()
    def pressed(
        self, db: Session, sent: list, bank: str, groceries: str, unauth_client: TestClient
    ) -> tuple[Transaction, Any]:
        """A Transaction, and pressing Confirm on its push on an iPhone."""
        _phone(db, TEST_USER_ID, "iphone", platform="ios")
        tx = _tx(db, bank, -5_000_000, "POS SHOPRITE LEKKI")
        tell(db, TEST_USER_ID, [tx])
        [data] = [push["data"] for push in sent if push["to"] == "iphone"]

        def press(confirm_pass: str = data["confirm_pass"]) -> int:
            sending = {"confirm_pass": confirm_pass}
            return unauth_client.post("/pushes/confirm", json=sending).status_code

        return tx, press

    def test_it_confirms_without_a_sign_in(
        self, db: Session, pressed: tuple[Transaction, Any], groceries: str
    ):
        tx, press = pressed
        assert press() == 204
        db.refresh(tx)
        assert (str(tx.category_id), tx.to_review) == (groceries, False)
        # Pressed twice, or reviewed in the app first.
        assert press() == 204

    def test_only_an_iphone_gets_one_and_only_to_confirm(
        self, db: Session, sent: list, bank: str, groceries: str
    ):
        _phone(db, TEST_USER_ID, "iphone", platform="ios")
        tell(db, TEST_USER_ID, [_tx(db, bank, -5_000_000, "POS SHOPRITE LEKKI")])
        tell(db, TEST_USER_ID, [_tx(db, bank, -5_000_000, "TRF TO ADE BELLO")])
        has = {(p["to"], p["categoryId"]): "confirm_pass" in p["data"] for p in sent}
        assert has == {
            ("phone", "tx_confirm"): False,
            ("iphone", "tx_confirm"): True,
            ("phone", "tx_choose"): False,
            ("iphone", "tx_choose"): False,
        }

    def test_an_iphone_wakes_the_app_for_its_widgets(
        self, db: Session, sent: list, bank: str, groceries: str
    ):
        _phone(db, TEST_USER_ID, "iphone", platform="ios")
        tell(db, TEST_USER_ID, [_tx(db, bank, -5_000_000, "POS SHOPRITE LEKKI")])
        assert {p["to"]: p.get("contentAvailable") for p in sent} == {
            "phone": None,
            "iphone": True,
        }

    def test_it_does_not_change_what_was_reviewed_since(
        self, db: Session, pressed: tuple[Transaction, Any], client: TestClient
    ):
        tx, press = pressed
        rent = make_category(db, make_group(db, name="Home"), name="Rent")
        done = client.post(
            f"/plans/{TEST_PLAN_ID}/review/categorise",
            json={"transaction_ids": [tx.id], "category_id": rent},
        )
        assert done.json()["changed"] == 1
        assert press() == 204
        db.refresh(tx)
        assert str(tx.category_id) == rent

    def test_an_old_one_and_a_made_up_one_do_nothing(
        self, db: Session, pressed: tuple[Transaction, Any]
    ):
        tx, press = pressed
        with patch.object(ConfirmPass, "GOOD_FOR", timedelta(seconds=-1)):
            old = ConfirmPass(TEST_USER_ID, TEST_PLAN_ID, tx.id, str(tx.category_id)).seal()
        # Encrypted with the same key, for something else.
        for bad in (old, "x", "é", encrypt_pii("0123456789")):
            assert press(bad) == 401
        db.refresh(tx)
        assert tx.to_review

    def test_not_once_their_access_ended_or_they_left(
        self, db: Session, pressed: tuple[Transaction, Any]
    ):
        tx, press = pressed
        subscribe(db, TEST_USER_ID, days=-1)
        assert press() == 402
        subscribe(db, TEST_USER_ID)
        db.query(PlanMember).filter(PlanMember.user_id == TEST_USER_ID).delete()
        db.flush()
        assert press() == 404
        db.refresh(tx)
        assert tx.to_review

    def test_it_is_not_a_sign_in(
        self, pressed: tuple[Transaction, Any], sent: list, unauth_client: TestClient
    ):
        [data] = [push["data"] for push in sent if push["to"] == "iphone"]
        headers = {"Authorization": f"Bearer {data['confirm_pass']}"}
        assert unauth_client.get("/plans", headers=headers).status_code == 401
