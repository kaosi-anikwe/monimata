# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Tests for the accounts router."""

from __future__ import annotations

import uuid
from xml.etree.ElementTree import fromstring

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.plan import Plan, PlanMember, PlanRole
from tests.conftest import (
    PLAN_URL,
    TEST_PLAN_ID,
    make_account,
    make_transaction,
    make_user,
)


class TestSupportedBanks:
    def test_returns_list(self, client: TestClient):
        resp = client.get("/accounts/supported-banks")
        assert resp.status_code == 200
        data = resp.json()
        assert isinstance(data, list)
        # Each entry should have slug, name, channels
        if data:
            assert "slug" in data[0]
            assert "name" in data[0]
            assert "channels" in data[0]

    def test_every_bank_has_a_logo(self, client: TestClient):
        for bank in client.get("/accounts/supported-banks").json():
            assert bank["logo_url"], bank["slug"]
            logo = client.get(bank["logo_url"])
            assert logo.status_code == 200
            assert logo.headers["content-type"] == "image/svg+xml"


class TestGmailFilter:
    @pytest.fixture(autouse=True)
    def _user(self, db: Session) -> None:
        make_user(db)

    def test_needs_a_subscription(self, client: TestClient, db: Session):
        from tests.conftest import TEST_USER_ID, subscribe

        subscribe(db, TEST_USER_ID, days=-1)
        resp = client.get("/accounts/gmail-filter", params={"bank_slugs": ["gtbank"]})
        assert resp.status_code == 402

    def test_returns_xml_for_valid_bank(self, client: TestClient):
        resp = client.get("/accounts/gmail-filter", params={"bank_slugs": ["gtbank"]})
        assert resp.status_code == 200
        assert resp.headers["content-type"] == "application/xml"
        assert "monimata-gmail-filter.xml" in resp.headers["content-disposition"]

        root = fromstring(resp.content)
        ns = {"atom": "http://www.w3.org/2005/Atom", "apps": "http://schemas.google.com/apps/2006"}

        # One entry per subject keyword — each has from, subject, forwardTo
        entries = root.findall(".//atom:entry", ns)
        assert len(entries) > 0

        # Check first entry has the expected structure
        first_props = entries[0].findall("apps:property", ns)
        first_map: dict[str, str] = {str(p.get("name")): str(p.get("value")) for p in first_props}
        assert first_map["forwardTo"] == "testuser@monimata.ng"
        assert "gtbank.com" in first_map["from"]
        assert first_map["shouldNeverSpam"] == "true"
        # subject should be a quoted phrase
        assert first_map["subject"].startswith('"')
        assert first_map["subject"].endswith('"')

        # All entries should have subject keywords for this bank
        all_subjects = {
            str(p.get("value"))
            for entry in entries
            for p in entry.findall("apps:property", ns)
            if p.get("name") == "subject"
        }
        assert '"Transaction Alert"' in all_subjects

    def test_multiple_banks(self, client: TestClient):
        resp = client.get("/accounts/gmail-filter", params={"bank_slugs": ["gtbank", "access"]})
        assert resp.status_code == 200
        root = fromstring(resp.content)
        ns = {"atom": "http://www.w3.org/2005/Atom", "apps": "http://schemas.google.com/apps/2006"}
        entries = root.findall(".//atom:entry", ns)

        # Should have entries for both banks
        all_from = {
            str(p.get("value"))
            for entry in entries
            for p in entry.findall("apps:property", ns)
            if p.get("name") == "from"
        }
        assert any("gtbank.com" in v for v in all_from)
        assert any("accessbankplc.com" in v for v in all_from)

    def test_invalid_bank_slug(self, client: TestClient):
        resp = client.get("/accounts/gmail-filter", params={"bank_slugs": ["nonexistent"]})
        assert resp.status_code == 400
        assert "Unsupported bank" in resp.json()["detail"]

    def test_missing_bank_slugs(self, client: TestClient):
        resp = client.get("/accounts/gmail-filter")
        assert resp.status_code == 422


def _create(client: TestClient, **body) -> dict:
    payload = {"name": "Wallet", "account_type": "cash", "currency": "NGN", "balance": 0}
    payload.update(body)
    resp = client.post(f"{PLAN_URL}/accounts", json=payload)
    assert resp.status_code == 201, resp.text
    return resp.json()


def _rta(db: Session) -> int:
    from app.core import clock
    from app.services.budget_engine import Ledger

    return Ledger.load(db, TEST_PLAN_ID).ready_to_assign(clock.current_month())


class TestListAccounts:
    def test_empty_list(self, client: TestClient, db: Session):
        make_user(db)
        resp = client.get(f"{PLAN_URL}/accounts")
        assert resp.status_code == 200
        assert resp.json() == []

    def test_shows_only_the_last_four_digits(self, client: TestClient, db: Session):
        make_user(db)
        make_account(db, institution="GTBank")
        [account] = client.get(f"{PLAN_URL}/accounts").json()
        assert account["institution"] == "GTBank"
        assert account["account_number_last4"] == "7890"
        assert "account_number" not in account

    def test_lists_closed_accounts_too(self, client: TestClient, db: Session):
        make_user(db)
        account = _create(client)
        client.post(f"{PLAN_URL}/accounts/{account['id']}/close", json={})
        [listed] = client.get(f"{PLAN_URL}/accounts").json()
        assert listed["closed_at"] is not None

    def test_compares_with_the_balance_the_bank_stated(self, client: TestClient, db: Session):
        from app.models.transaction import Transaction, TransactionSource

        make_user(db)
        account_id = make_account(db)
        tx_id = make_transaction(db, TEST_PLAN_ID, account_id, amount=50_000, tx_type="credit")
        tx = db.get(Transaction, tx_id)
        assert tx is not None
        tx.balance_after = 80_000
        tx.source = TransactionSource.bank_alert
        db.commit()
        [account] = client.get(f"{PLAN_URL}/accounts").json()
        assert account["bank_balance_from"] == "alert"
        assert account["bank_balance"] == 80_000
        assert account["bank_difference"] == 30_000


class TestCreateAccount:
    def test_cash_starting_balance_goes_to_ready_to_assign(self, client: TestClient, db: Session):
        make_user(db)
        account = _create(client, balance=32_200_000)
        assert account["institution"] == "Cash"
        assert account["account_type"] == "cash"
        assert account["balance"] == 32_200_000
        assert account["transaction_count"] == 1
        assert _rta(db) == 32_200_000

    def test_supported_bank_needs_its_account_number(self, client: TestClient, db: Session):
        make_user(db)
        body = {"name": "GTBank", "account_type": "current", "currency": "NGN"}
        resp = client.post(f"{PLAN_URL}/accounts", json={**body, "bank_slug": "gtbank"})
        assert resp.status_code == 422
        account = _create(client, **body, bank_slug="gtbank", account_number="0123456789")
        assert account["bank_slug"] == "gtbank"
        assert account["account_number_last4"] == "6789"

    def test_one_account_number_in_one_plan(self, client: TestClient, db: Session):
        from tests.conftest import TEST_USER_ID

        make_user(db)
        plan = Plan(id=str(uuid.uuid4()), name="Second", created_by=TEST_USER_ID)
        db.add(plan)
        db.flush()
        db.add(PlanMember(plan_id=plan.id, user_id=TEST_USER_ID, role=PlanRole.owner))
        db.commit()
        body = {
            "name": "GTBank",
            "account_type": "savings",
            "currency": "NGN",
            "bank_slug": "gtbank",
            "account_number": "0123456789",
        }
        assert client.post(f"/plans/{plan.id}/accounts", json=body).status_code == 201
        resp = client.post(f"{PLAN_URL}/accounts", json=body)
        assert resp.status_code == 409
        assert "another of your plans" in resp.json()["detail"]

    def test_other_bank_is_counted(self, client: TestClient, db: Session):
        from app.models.bank_request import BankRequest

        make_user(db)
        _create(client, name="Moniepoint", account_type="current", institution="Moniepoint")
        _create(client, name="Shop", account_type="current", institution=" moniepoint ")
        request = db.get(BankRequest, "moniepoint")
        assert request is not None and request.count == 2

    def test_currency_must_be_the_plans(self, client: TestClient, db: Session):
        make_user(db)
        resp = client.post(
            f"{PLAN_URL}/accounts",
            json={"name": "Dom", "account_type": "cash", "currency": "USD"},
        )
        assert resp.status_code == 422
        assert "Open a plan in USD" in resp.json()["detail"]

    def test_cash_has_no_bank(self, client: TestClient, db: Session):
        make_user(db)
        resp = client.post(
            f"{PLAN_URL}/accounts",
            json={"name": "x", "account_type": "cash", "currency": "NGN", "bank_slug": "gtbank"},
        )
        assert resp.status_code == 422


class TestUpdateAccount:
    def test_edits_only_what_is_sent(self, client: TestClient, db: Session):
        make_user(db)
        account = _create(client, name="Wallet", note="Pocket money")
        resp = client.patch(
            f"{PLAN_URL}/accounts/{account['id']}", json={"exclude_from_net_worth": True}
        )
        assert resp.status_code == 200
        assert resp.json()["note"] == "Pocket money"
        resp = client.patch(f"{PLAN_URL}/accounts/{account['id']}", json={"note": None})
        assert resp.json()["note"] is None
        assert resp.json()["exclude_from_net_worth"] is True

    def test_cash_stays_cash(self, client: TestClient, db: Session):
        make_user(db)
        account = _create(client)
        resp = client.patch(
            f"{PLAN_URL}/accounts/{account['id']}", json={"account_type": "savings"}
        )
        assert resp.status_code == 422


class TestReconcileAccount:
    def test_matching_balance_records_the_check(self, client: TestClient, db: Session):
        make_user(db)
        account = _create(client, balance=10_000)
        resp = client.post(
            f"{PLAN_URL}/accounts/{account['id']}/reconcile", json={"balance": 10_000}
        )
        assert resp.json() == {"delta": 0, "transaction_id": None}
        [listed] = client.get(f"{PLAN_URL}/accounts").json()
        assert listed["reconciled_at"] is not None

    def test_difference_is_an_adjustment(self, client: TestClient, db: Session):
        make_user(db)
        account = _create(client, balance=10_000)
        resp = client.post(
            f"{PLAN_URL}/accounts/{account['id']}/reconcile", json={"balance": 7_500}
        )
        assert resp.json()["delta"] == -2_500
        assert _rta(db) == 7_500


class TestCloseAccount:
    def test_needs_a_home_for_what_is_left(self, client: TestClient, db: Session):
        make_user(db)
        account = _create(client, balance=5_000)
        resp = client.post(f"{PLAN_URL}/accounts/{account['id']}/close", json={})
        assert resp.status_code == 409

    def test_transfer_moves_the_balance_without_touching_ready_to_assign(
        self, client: TestClient, db: Session
    ):
        make_user(db)
        old = _create(client, name="Old", balance=5_000)
        new = _create(client, name="New", balance=1_000)
        resp = client.post(
            f"{PLAN_URL}/accounts/{old['id']}/close", json={"to_account_id": new["id"]}
        )
        assert resp.status_code == 200
        assert resp.json()["balance"] == 0
        balances = {a["name"]: a["balance"] for a in client.get(f"{PLAN_URL}/accounts").json()}
        assert balances == {"Old": 0, "New": 6_000}
        assert _rta(db) == 6_000

    def test_adjustment_leaves_ready_to_assign(self, client: TestClient, db: Session):
        make_user(db)
        account = _create(client, balance=5_000)
        resp = client.post(f"{PLAN_URL}/accounts/{account['id']}/close", json={"adjust": True})
        assert resp.status_code == 200
        assert _rta(db) == 0

    def test_reopen(self, client: TestClient, db: Session):
        make_user(db)
        account = _create(client)
        client.post(f"{PLAN_URL}/accounts/{account['id']}/close", json={})
        resp = client.post(f"{PLAN_URL}/accounts/{account['id']}/reopen")
        assert resp.json()["closed_at"] is None


class TestDeleteAccount:
    def test_removes_the_account_and_its_transfers(self, client: TestClient, db: Session):
        from app.models.transaction import Transaction

        make_user(db)
        old = _create(client, name="Old", balance=5_000)
        new = _create(client, name="New")
        client.post(f"{PLAN_URL}/accounts/{old['id']}/close", json={"to_account_id": new["id"]})
        resp = client.delete(f"{PLAN_URL}/accounts/{old['id']}")
        assert resp.status_code == 204
        [left] = client.get(f"{PLAN_URL}/accounts").json()
        assert left["balance"] == 0
        assert db.query(Transaction).filter(Transaction.transfer_id.isnot(None)).count() == 0

    def test_not_found(self, client: TestClient, db: Session):
        make_user(db)
        resp = client.delete(f"{PLAN_URL}/accounts/{uuid.uuid4()}")
        assert resp.status_code == 404
