# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Bank alerts (7k): holding alerts MoniMata can't place, the Forwarding
Address, each account's alert status, and the Start Date rule."""

from __future__ import annotations

import base64
import re
from datetime import UTC, date, datetime, timedelta
from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.bank_account import BankAccount
from app.models.held_alert import HeldAlert
from app.models.nudge import Nudge
from app.models.plan import PlanMember, PlanRole
from app.models.transaction import Transaction
from app.models.user import User
from app.services.held_alerts import (
    alert_status,
    alerts_work,
    purge,
    quiet_days,
    release,
    tell_quiet_accounts,
)
from app.services.webhook import handle_pdf_attachments
from tests.conftest import (
    PLAN_URL,
    TEST_PLAN_ID,
    TEST_PLAN_ID_2,
    TEST_USER_ID,
    TEST_USER_ID_2,
    make_account,
    make_category,
    make_group,
    make_transaction,
    make_user,
    signed_by,
    subscribe,
)

SECRET = "test-webhook-secret"


def _opay(amount: str, balance: str, ref: str, name: str = "SADE OKOYE") -> str:
    return (
        f"Your transfer of *₦{amount}* is successful\n"
        f"Your available balance is *₦{balance}*\n"
        f"Transaction No.: *{ref}*\n"
        "Transaction Date: *Dec 20th, 2026 11:34:04*\n"
        f"Name: *POS Transfer-{name}*\n"
        "Bank: *Access Bank*\n"
    )


def _send(
    client: TestClient,
    body: str,
    sender: str = "no-reply@opay-nigeria.com",
    authentication: str | None = None,
    attachments: list[dict] | None = None,
) -> dict:
    """An email as the worker hands it over, signed by its sender's domain
    unless *authentication* says otherwise."""
    with patch.object(settings, "BANK_ALERT_WEBHOOK_SECRET", SECRET):
        resp = client.post(
            "/webhooks/bank-alerts",
            json={
                "to": f"testuser-{TEST_USER_ID[:8]}@monimata.ng",
                "from": sender,
                "authentication": authentication or signed_by(sender.partition("@")[2]),
                "subject": "Transaction alert",
                "body": body,
                "attachments": attachments or [],
            },
            headers={"X-MoniMata-Secret": SECRET},
        )
    assert resp.status_code == 200, resp.text
    return resp.json()


def _held(db: Session) -> list[HeldAlert]:
    return db.query(HeldAlert).order_by(HeldAlert.date).all()


def _updates(db: Session, trigger: str) -> list[Nudge]:
    return db.query(Nudge).filter(Nudge.trigger_type == trigger).all()


class TestHolding:
    def test_an_alert_for_an_account_not_added_is_held_and_told_once(
        self, client: TestClient, db: Session
    ):
        make_user(db)
        assert _send(client, _opay("1,500.00", "8,500.00", "REF1")) == {
            "status": "held",
            "reason": "unknown",
        }
        _send(client, _opay("500.00", "8,000.00", "REF2"))
        # The same alert forwarded twice is held once.
        assert _send(client, _opay("500.00", "8,000.00", "REF2"))["reason"] == "duplicate"

        held = _held(db)
        assert [(h.reason, h.bank_slug, h.amount) for h in held] == [
            ("unknown", "opay", 1_500_000),
            ("unknown", "opay", 500_000),
        ]
        assert len(_updates(db, "alert_held")) == 1
        assert db.query(Transaction).count() == 0

    def test_an_alert_for_the_one_account_at_its_bank_is_recorded(
        self, client: TestClient, db: Session
    ):
        make_user(db)
        account = make_account(db, bank_slug="opay")
        assert _send(client, _opay("1,500.00", "8,500.00", "REF1"))["status"] == "ok"
        tx = db.query(Transaction).one()
        assert (tx.account_id, tx.amount) == (account, -1_500_000)
        assert _held(db) == []

    def test_the_log_names_an_alert_without_what_it_says(
        self, client: TestClient, db: Session, app_log
    ):
        app_log.set_level("DEBUG", logger="app")
        make_user(db)
        make_account(db, institution="OPay", bank_slug="opay")
        assert _send(client, _opay("4,217.00", "8,500.00", "REF1"))["status"] == "ok"
        assert _send(client, "You sent ₦4,217.00")["reason"] == "parsing_failed"
        assert "REF1" in app_log.text
        # A random id can have any of these digits in it.
        logged = re.sub(r"[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}", "", app_log.text)
        for said in ("4217", "4,217", "8500", "8,500", "RITA", "Transaction alert"):
            assert said not in logged

    def test_an_alert_that_could_be_two_accounts_waits_for_the_user_to_pick(
        self, client: TestClient, db: Session
    ):
        make_user(db)
        make_account(db, bank_slug="opay")
        second = make_account(db, bank_slug="opay", account_number="8100000001")
        _send(client, _opay("1,500.00", "8,500.00", "REF1"))
        [group] = client.get("/alerts/held").json()
        assert group["reason"] == "ambiguous"
        # Neither has a nickname, so only their numbers tell them apart.
        assert len({a["name"] for a in group["accounts"]}) == 1
        assert len({a["last4"] for a in group["accounts"]}) == 2
        # The update leads to them.
        [update] = _updates(db, "alert_held")
        assert update.context is not None
        assert update.context["held_key"] == group["key"]

        resp = client.post("/alerts/held/assign", json={"key": group["key"], "account_id": second})
        assert resp.json() == {"added": 1}
        assert db.query(Transaction).one().account_id == second
        assert client.get("/alerts/held").json() == []

    def test_the_app_hears_of_every_held_alert(self, client: TestClient, db: Session):
        make_user(db)
        with patch("app.ws_manager.notify_user") as notify:
            _send(client, _opay("1,500.00", "8,500.00", "REF1"))
            _send(client, _opay("500.00", "8,000.00", "REF2"))
        assert [c.args[1] for c in notify.call_args_list] == [["accounts"], ["accounts"]]

    def test_an_alert_for_a_closed_account_comes_in_when_it_reopens(
        self, client: TestClient, db: Session
    ):
        make_user(db)
        account = make_account(db, bank_slug="opay")
        db.get(BankAccount, account).closed_at = datetime.now(UTC)  # type: ignore[union-attr]
        db.commit()
        assert _send(client, _opay("1,500.00", "8,500.00", "REF1"))["reason"] == "closed"
        assert len(_updates(db, "alert_held_closed")) == 1

        client.post(f"{PLAN_URL}/accounts/{account}/reopen")
        assert db.query(Transaction).one().account_id == account
        assert _held(db) == []

    def test_adding_the_account_starts_it_from_its_held_alerts(
        self, client: TestClient, db: Session
    ):
        make_user(db)
        _send(client, _opay("1,500.00", "8,500.00", "REF1"))
        _send(client, _opay("500.00", "8,000.00", "REF2"))
        received = {}
        for alert in _held(db):
            alert.created_at = datetime(2026, 12, 20, 11, 0, tzinfo=UTC)
            received[alert.external_ref] = alert.created_at
        db.commit()
        [group] = client.get("/alerts/held").json()
        # The balance before the first alert: ₦8,500 + ₦1,500.
        assert group["start_balance"] == 10_000_000

        resp = client.post(
            f"{PLAN_URL}/accounts",
            json={
                "name": "OPay",
                "account_type": "savings",
                "currency": "NGN",
                "balance": 0,
                "bank_slug": "opay",
                "account_number": "8100000000",
                "from_alerts": True,
            },
        )
        assert resp.status_code == 201, resp.text
        body = resp.json()
        assert body["balance"] == 8_000_000
        assert body["start_date"] == "2026-12-20"
        assert _held(db) == []
        # A released alert keeps the time it reached MoniMata.
        arrived = {tx.external_ref: tx.created_at for tx in db.query(Transaction).all()}
        assert arrived["REF1"] == received["REF1"]

    def test_held_alerts_go_after_30_days(self, client: TestClient, db: Session):
        make_user(db)
        _send(client, _opay("1,500.00", "8,500.00", "REF1"))
        held = _held(db)[0]
        held.created_at = datetime.now(UTC) - timedelta(days=31)
        db.commit()
        assert purge(db) == 1
        assert _held(db) == []

    def test_forgetting_a_group(self, client: TestClient, db: Session):
        make_user(db)
        _send(client, _opay("1,500.00", "8,500.00", "REF1"))
        [group] = client.get("/alerts/held").json()
        client.delete("/alerts/held", params={"key": group["key"]})
        assert _held(db) == []


class TestLockedPlan:
    """A plan its owner's subscription has stopped paying for."""

    ALERT = ("1,500.00", "8,500.00", "REF1")

    def _in_two(self, db: Session) -> None:
        """The user's own plan is locked, and they share one that's open."""
        make_user(db)
        make_user(db, TEST_USER_ID_2)
        subscribe(db, TEST_USER_ID, days=-1)
        db.add(PlanMember(plan_id=TEST_PLAN_ID_2, user_id=TEST_USER_ID, role=PlanRole.member))
        db.commit()

    def _statement(self, db: Session) -> tuple[dict | None, MagicMock]:
        opened = MagicMock(bank_slug="opay", account_number="1234567890")
        user = db.get(User, TEST_USER_ID)
        assert user is not None
        with (
            patch("app.services.webhook.open_statement", return_value=opened),
            patch("app.services.webhook.start_reading") as reading,
        ):
            pdf = [{"content": base64.b64encode(b"%PDF").decode(), "filename": "s.pdf"}]
            return handle_pdf_attachments(db, pdf, user, "no-reply@opay-nigeria.com", ""), reading

    def test_nothing_is_read_once_every_plan_is_locked(self, client: TestClient, db: Session):
        make_user(db)
        make_account(db, bank_slug="opay")
        subscribe(db, TEST_USER_ID, days=-1)
        with patch("app.routers.webhooks.handle_email_alert") as read:
            assert _send(client, _opay(*self.ALERT)) == {"status": "skipped", "reason": "no_access"}
        read.assert_not_called()
        assert _held(db) == []
        assert db.query(Nudge).count() == 0

    def test_a_renewal_can_be_a_little_late(self, client: TestClient, db: Session):
        make_user(db)
        make_account(db, bank_slug="opay")
        subscribe(db, TEST_USER_ID, days=-0.5 / 24)
        assert _send(client, _opay(*self.ALERT))["status"] == "ok"

    def test_it_comes_in_again_after_renewing(self, client: TestClient, db: Session):
        make_user(db)
        make_account(db, bank_slug="opay")
        subscribe(db, TEST_USER_ID, days=-1)
        _send(client, _opay(*self.ALERT))
        subscribe(db, TEST_USER_ID)
        assert _send(client, _opay("500.00", "8,000.00", "REF2"))["status"] == "ok"
        assert db.query(Transaction).one().amount == -500_000

    def test_only_the_open_plan_gets_its_alerts(self, client: TestClient, db: Session):
        self._in_two(db)
        make_account(db, bank_slug="opay")
        assert _send(client, _opay(*self.ALERT)) == {"status": "skipped", "reason": "plan_locked"}
        assert _held(db) == []

        db.query(BankAccount).update({"plan_id": TEST_PLAN_ID_2})
        db.commit()
        assert _send(client, _opay(*self.ALERT))["status"] == "ok"

    def test_one_that_could_be_for_either_plan_is_asked_about(
        self, client: TestClient, db: Session
    ):
        self._in_two(db)
        locked = make_account(db, bank_slug="opay")
        shared = make_account(db, TEST_PLAN_ID_2, bank_slug="opay", account_number="8100000001")
        assert _send(client, _opay(*self.ALERT))["reason"] == "ambiguous"
        [group] = client.get("/alerts/held").json()
        assert [a["id"] for a in group["accounts"]] == [shared]
        resp = client.post("/alerts/held/assign", json={"key": group["key"], "account_id": locked})
        assert resp.status_code == 404

        subscribe(db, TEST_USER_ID)
        [group] = client.get("/alerts/held").json()
        assert {a["id"] for a in group["accounts"]} == {locked, shared}

    def test_a_statement_by_email_is_left_alone(self, db: Session):
        self._in_two(db)
        make_account(db, bank_slug="opay")
        outcome, reading = self._statement(db)
        assert outcome == {"status": "skipped", "reason": "plan_locked"}
        reading.assert_not_called()

        subscribe(db, TEST_USER_ID)
        outcome, reading = self._statement(db)
        assert outcome == {"status": "accepted"}
        reading.assert_called_once()

    def test_its_accounts_havent_gone_quiet(self, db: Session):
        make_user(db)
        account = make_account(db, bank_slug="opay")
        for days in (20, 19, 18, 17):
            tx = make_transaction(db, TEST_PLAN_ID, account, source="bank_alert")
            db.get(Transaction, tx).created_at = datetime.now(UTC) - timedelta(days=days)  # type: ignore[union-attr]
        subscribe(db, TEST_USER_ID, days=-1)
        db.commit()
        assert tell_quiet_accounts(db) == 0
        # Nor is that the first thing they hear on renewing.
        subscribe(db, TEST_USER_ID)
        assert tell_quiet_accounts(db) == 0
        assert _updates(db, "alerts_quiet") == []


class TestForwarding:
    def test_the_address_and_gmails_request(self, client: TestClient, db: Session):
        make_user(db)
        assert client.get("/alerts/forwarding").json()["requested_at"] is None

        with patch("app.services.webhook.send_email", return_value=True):
            _send(
                client,
                "ada@gmail.com has requested to automatically forward mail.\n"
                "https://mail.google.com/mail/vf-abc123",
                sender="forwarding-noreply@google.com",
            )
        assert db.get(User, TEST_USER_ID).forwarding_requested_at is not None  # type: ignore[union-attr]


class TestAlertStatus:
    def _status(self, client: TestClient) -> dict:
        [account] = client.get(f"{PLAN_URL}/accounts").json()
        return account["alerts"]

    def test_not_set_up_then_waiting_then_working(self, client: TestClient, db: Session):
        make_user(db)
        make_account(db, bank_slug="opay")
        assert self._status(client)["state"] == "not_set_up"

        db.get(User, TEST_USER_ID).forwarding_requested_at = datetime.now(UTC)  # type: ignore[union-attr]
        db.commit()
        assert self._status(client)["state"] == "waiting"

        _send(client, _opay("1,500.00", "8,500.00", "REF1"))
        assert self._status(client)["state"] == "working"

    def test_a_forwarded_statement_shows_the_forwarding_works(
        self, client: TestClient, db: Session
    ):
        make_user(db)
        make_account(db, bank_slug="opay")
        opened = MagicMock(bank_slug="opay", account_number="1234567890")
        pdf = {
            "content": base64.b64encode(b"%PDF").decode(),
            "filename": "s.pdf",
            "mimeType": "application/pdf",
        }
        with (
            patch("app.services.webhook.open_statement", return_value=opened),
            patch("app.services.webhook.start_reading"),
        ):
            # By hand, from their own address: nothing was set up for that.
            by_hand = f"testuser-{TEST_USER_ID[:8]}@example.com"
            assert _send(client, "", by_hand, attachments=[pdf]) == {"status": "accepted"}
            assert self._status(client)["state"] == "not_set_up"

            assert _send(client, "", attachments=[pdf]) == {"status": "accepted"}
        assert self._status(client)["state"] == "waiting"
        # Gmail never asked, so the guide doesn't say it did.
        assert client.get("/alerts/forwarding").json()["requested_at"] is None

    def test_an_alert_a_statement_was_ahead_of_still_arrived(self, client: TestClient, db: Session):
        make_user(db)
        account = make_account(db, bank_slug="opay")
        tx = make_transaction(db, TEST_PLAN_ID, account, source="statement")
        db.get(Transaction, tx).external_ref = "REF1"  # type: ignore[union-attr]
        db.commit()
        assert self._status(client)["state"] == "not_set_up"

        assert _send(client, _opay("1,500.00", "8,500.00", "REF1"))["reason"] == "duplicate"
        status = self._status(client)
        assert status["state"] == "working"
        assert status["last_alert_at"] is not None

    def test_banks_without_alerts_have_no_status(self, client: TestClient, db: Session):
        make_user(db)
        make_account(db, bank_slug="testbank")
        assert client.get(f"{PLAN_URL}/accounts").json()[0]["alerts"] is None

    def test_quiet_is_three_usual_gaps_and_at_least_four_days(self):
        now = datetime(2026, 12, 23, tzinfo=UTC)
        daily = [now - timedelta(days=d) for d in range(3, 13)]
        assert quiet_days(daily, now) is None  # 3 days: not yet 4
        assert quiet_days([t - timedelta(days=2) for t in daily], now) == 5
        weekly = [now - timedelta(days=10 + 7 * w) for w in range(5)]
        assert quiet_days(weekly, now) is None  # 10 days, but alerts come weekly
        assert quiet_days([], now) is None

    def test_alerts_that_add_nothing_keep_an_account_from_going_quiet(self, db: Session):
        make_user(db)
        account = make_account(db, bank_slug="opay")
        now = datetime.now(UTC)
        for days in (20, 19, 18, 17):
            tx = make_transaction(db, TEST_PLAN_ID, account, source="bank_alert")
            db.get(Transaction, tx).created_at = now - timedelta(days=days)  # type: ignore[union-attr]
        found = db.get(BankAccount, account)
        assert found is not None
        db.commit()
        assert alert_status(db, found, None).state == "quiet"
        found.known_alert_at = now
        db.commit()
        assert alert_status(db, found, None).state == "working"
        assert tell_quiet_accounts(db) == 0
        # It hadn't come yet, on an evening before it.
        assert not alerts_work(db, TEST_USER_ID, now - timedelta(days=1))

    def test_a_quiet_account_is_told_once_per_spell(self, client: TestClient, db: Session):
        make_user(db)
        account = make_account(db, bank_slug="opay")
        for days in (20, 19, 18, 17):
            tx = make_transaction(db, TEST_PLAN_ID, account, source="bank_alert")
            db.get(Transaction, tx).created_at = datetime.now(UTC) - timedelta(days=days)  # type: ignore[union-attr]
        db.commit()

        assert tell_quiet_accounts(db) == 1
        assert tell_quiet_accounts(db) == 0
        assert len(_updates(db, "alerts_quiet")) == 1
        assert self._status(client)["state"] == "quiet"


class TestStartDate:
    def test_transactions_before_the_start_date_are_history(self, client: TestClient, db: Session):
        from app.core import clock
        from app.services.budget_engine import Ledger

        make_user(db)
        account = make_account(db, start_date=date(2026, 12, 10))
        make_transaction(
            db,
            TEST_PLAN_ID,
            account,
            amount=5_000_000,
            tx_type="credit",
            date=datetime(2026, 12, 9, 12, tzinfo=UTC),
        )
        make_transaction(
            db,
            TEST_PLAN_ID,
            account,
            amount=2_000_000,
            tx_type="credit",
            date=datetime(2026, 12, 10, 12, tzinfo=UTC),
        )
        assert Ledger.load(db, TEST_PLAN_ID).ready_to_assign(clock.current_month()) == 2_000_000


def test_rows_show_the_banks_description_tidied(client: TestClient, db: Session):
    make_user(db)
    account = make_account(db, bank_slug="opay")
    make_transaction(
        db, TEST_PLAN_ID, account, narration="POS Transfer-SEGUN COLE", source="bank_alert"
    )
    make_transaction(db, TEST_PLAN_ID, account, narration="LUNCH WITH ADA")
    items = client.get(f"{PLAN_URL}/transactions", params={"type": "all"}).json()["items"]
    assert sorted(t["display_name"] for t in items) == ["LUNCH WITH ADA", "Segun Cole"]


def test_opay_dates_read_short_and_full_months():
    from app.services.ingestion.banks.opay.email import _parse_date

    short = _parse_date("Dec 20th, 2026 11:34:04")
    full = _parse_date("December 20th, 2026 11:34:04")
    assert short is not None and short == full
    assert short.isoformat() == "2026-12-20T10:34:04+00:00"


class TestAddedByHand:
    """What the user added before its alert came is the same payment."""

    AT = datetime(2026, 12, 20, 9, tzinfo=UTC)

    def _mine(self, db: Session, account: str, narration: str = "lunch", **over) -> str:
        return make_transaction(
            db,
            TEST_PLAN_ID,
            account,
            amount=-1_500_000,
            narration=narration,
            **{"date": self.AT, **over},
        )

    def test_its_alert_takes_its_place(self, client: TestClient, db: Session):
        make_user(db)
        account = make_account(db, bank_slug="opay")
        food = make_category(db, make_group(db))
        mine = self._mine(db, account, category_id=food)
        _send(client, _opay("1,500.00", "8,500.00", "REF1"))
        tx = db.query(Transaction).one()
        # The bank's date, balance and reference, and everything the user said.
        assert (str(tx.id), tx.source, tx.external_ref) == (mine, "bank_alert", "REF1")
        assert (tx.narration, tx.category_id, tx.balance_after) == ("lunch", food, 8_500_000)

    def test_a_different_merchant_is_a_different_payment(self, client: TestClient, db: Session):
        make_user(db)
        self._mine(db, make_account(db, bank_slug="opay"), "KFC")
        _send(client, _opay("1,500.00", "8,500.00", "REF1", name="SHOPRITE"))
        assert db.query(Transaction).count() == 2
        assert not any(t.possible_duplicate_of for t in db.query(Transaction))

    def test_two_days_away_is_a_different_payment(self, client: TestClient, db: Session):
        make_user(db)
        account = make_account(db, bank_slug="opay")
        self._mine(db, account, date=self.AT - timedelta(days=2))
        _send(client, _opay("1,500.00", "8,500.00", "REF1"))
        assert db.query(Transaction).count() == 2

    def test_when_it_could_be_two_of_them_review_asks(self, client: TestClient, db: Session):
        make_user(db)
        account = make_account(db, bank_slug="opay")
        mine = {self._mine(db, account), self._mine(db, account, "bus")}
        _send(client, _opay("1,500.00", "8,500.00", "REF1"))
        alert = db.query(Transaction).filter(Transaction.external_ref == "REF1").one()
        assert str(alert.possible_duplicate_of) in mine
        assert alert.to_review

    def test_a_held_alert_takes_its_place_too(self, client: TestClient, db: Session):
        make_user(db)
        _send(client, _opay("1,500.00", "8,500.00", "REF1"))
        account = db.get(BankAccount, make_account(db, bank_slug="opay"))
        assert account is not None
        mine = self._mine(db, str(account.id))
        release(db, _held(db), account, TEST_USER_ID)
        assert [str(t.id) for t in db.query(Transaction)] == [mine]
