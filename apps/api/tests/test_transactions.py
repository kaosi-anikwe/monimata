"""Tests for the transactions router."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from unittest.mock import patch

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core import clock
from app.models.bank_account import BankAccount
from tests.conftest import (
    PLAN_URL,
    TEST_PLAN_ID,
    make_account,
    make_category,
    make_group,
    make_transaction,
    make_user,
)


def _patch(client: TestClient, tx: str, **changes):
    return client.patch(f"{PLAN_URL}/transactions/{tx}", json=changes)


def _entry(account: str, **over) -> dict:
    return {
        "account_id": account,
        "date": "2026-05-20T12:00:00Z",
        "amount": 5000,
        "type": "debit",
        **over,
    }


class TestListTransactions:
    def test_a_category_lists_its_split_lines(self, client: TestClient, db: Session):
        make_user(db)
        group = make_group(db)
        food, fuel = make_category(db, group, name="Food"), make_category(db, group, name="Fuel")
        tx = make_transaction(db, TEST_PLAN_ID, make_account(db), amount=-10_000)
        lines = [{"category_id": food, "amount": 6000}, {"category_id": fuel, "amount": 4000}]
        client.post(f"{PLAN_URL}/transactions/{tx}/split", json={"splits": lines})
        listed = client.get(f"{PLAN_URL}/transactions?category_id={fuel}").json()["items"]
        assert [t["id"] for t in listed] == [tx]
        # A split has categories, so it isn't waiting for one.
        assert client.get(f"{PLAN_URL}/transactions?to_review=true").json()["total"] == 0
        assert client.get(f"{PLAN_URL}/transactions/review-queue").json() is None

    def test_search_finds_memos(self, client: TestClient, db: Session):
        make_user(db)
        tx = make_transaction(db, TEST_PLAN_ID, make_account(db))
        _patch(client, tx, memo="Birthday cake")
        assert client.get(f"{PLAN_URL}/transactions?q=birthday").json()["total"] == 1

    def test_empty_list(self, client: TestClient, db: Session):
        make_user(db)
        resp = client.get(f"{PLAN_URL}/transactions")
        assert resp.status_code == 200
        data = resp.json()
        assert data["items"] == []
        assert data["total"] == 0

    def test_returns_transactions(self, client: TestClient, db: Session):
        make_user(db)
        acct_id = make_account(db)
        make_transaction(db, TEST_PLAN_ID, acct_id)
        resp = client.get(f"{PLAN_URL}/transactions")
        assert resp.status_code == 200
        data = resp.json()
        assert data["total"] == 1
        assert len(data["items"]) == 1

    def test_pagination(self, client: TestClient, db: Session):
        make_user(db)
        acct_id = make_account(db)
        for i in range(5):
            make_transaction(db, TEST_PLAN_ID, acct_id, narration=f"tx-{i}")
        resp = client.get(f"{PLAN_URL}/transactions?page=1&limit=2")
        data = resp.json()
        assert data["total"] == 5
        assert len(data["items"]) == 2
        assert data["page"] == 1
        assert data["limit"] == 2

    def test_filter_by_account(self, client: TestClient, db: Session):
        make_user(db)
        acct1 = make_account(db, institution="Bank A")
        acct2 = make_account(db, institution="Bank B")
        make_transaction(db, TEST_PLAN_ID, acct1)
        make_transaction(db, TEST_PLAN_ID, acct2)
        resp = client.get(f"{PLAN_URL}/transactions?account_id={acct1}")
        data = resp.json()
        assert data["total"] == 1

    def test_filter_uncategorized(self, client: TestClient, db: Session):
        make_user(db)
        acct_id = make_account(db)
        gid = make_group(db)
        cid = make_category(db, gid)
        make_transaction(db, TEST_PLAN_ID, acct_id, category_id=cid)
        make_transaction(db, TEST_PLAN_ID, acct_id)  # no category
        resp = client.get(f"{PLAN_URL}/transactions?to_review=true")
        data = resp.json()
        assert data["total"] == 1

    def test_our_own_adjustments_are_not_to_review(self, client: TestClient, db: Session):
        make_user(db)
        account = make_account(db)
        make_transaction(db, TEST_PLAN_ID, account, source="system")
        resp = client.get(f"{PLAN_URL}/transactions?to_review=true")
        assert resp.json()["total"] == 0

    def test_filter_by_date_range(self, client: TestClient, db: Session):
        make_user(db)
        acct_id = make_account(db)
        make_transaction(
            db,
            TEST_PLAN_ID,
            acct_id,
            date=datetime(2026, 1, 15, tzinfo=UTC),
        )
        make_transaction(
            db,
            TEST_PLAN_ID,
            acct_id,
            date=datetime(2026, 3, 15, tzinfo=UTC),
        )
        resp = client.get(f"{PLAN_URL}/transactions?start_date=2026-01-01&end_date=2026-01-31")
        data = resp.json()
        assert data["total"] == 1


class TestGetTransaction:
    def test_get_existing(self, client: TestClient, db: Session):
        make_user(db)
        acct_id = make_account(db)
        tx_id = make_transaction(db, TEST_PLAN_ID, acct_id)
        resp = client.get(f"{PLAN_URL}/transactions/{tx_id}")
        assert resp.status_code == 200
        assert resp.json()["id"] == tx_id

    def test_get_not_found(self, client: TestClient, db: Session):
        make_user(db)
        import uuid

        resp = client.get(f"{PLAN_URL}/transactions/{uuid.uuid4()}")
        assert resp.status_code == 404


class TestPatchTransaction:
    def test_update_memo(self, client: TestClient, db: Session):
        make_user(db)
        acct_id = make_account(db)
        gid = make_group(db)
        cid = make_category(db, gid)
        tx_id = make_transaction(
            db,
            TEST_PLAN_ID,
            acct_id,
            amount=-5000,
            category_id=cid,
        )
        resp = client.patch(f"{PLAN_URL}/transactions/{tx_id}", json={"memo": "new memo"})
        assert resp.status_code == 200
        assert resp.json()["memo"] == "new memo"

    def test_recategorize(self, client: TestClient, db: Session):
        make_user(db)
        acct_id = make_account(db)
        gid = make_group(db)
        cat1 = make_category(db, gid, name="Food")
        cat2 = make_category(db, gid, name="Transport")
        tx_id = make_transaction(
            db,
            TEST_PLAN_ID,
            acct_id,
            amount=-5000,
            category_id=cat1,
        )
        with patch("app.services.nudge_engine.evaluate_transaction_nudges"):
            resp = client.patch(
                f"{PLAN_URL}/transactions/{tx_id}",
                json={"category_id": cat2},
            )
        assert resp.status_code == 200
        assert resp.json()["category_id"] == cat2

    def test_invalid_category_rejected(self, client: TestClient, db: Session):
        make_user(db)
        acct_id = make_account(db)
        gid = make_group(db)
        cid = make_category(db, gid)
        tx_id = make_transaction(
            db,
            TEST_PLAN_ID,
            acct_id,
            amount=-5000,
            category_id=cid,
        )
        import uuid

        resp = client.patch(
            f"{PLAN_URL}/transactions/{tx_id}",
            json={"category_id": str(uuid.uuid4())},
        )
        assert resp.status_code == 422

    def test_money_out_keeps_a_category_once_it_has_one(self, client: TestClient, db: Session):
        make_user(db)
        account = make_account(db)
        category = make_category(db, make_group(db))
        out = make_transaction(db, TEST_PLAN_ID, account, category_id=category)
        back = make_transaction(
            db, TEST_PLAN_ID, account, amount=5000, tx_type="credit", category_id=category
        )
        assert _patch(client, out, category_id=None).status_code == 422
        # A refund can go back to being income.
        assert _patch(client, back, category_id=None).json()["category_id"] is None

    def test_what_is_left_out_stays_and_null_clears_the_memo(self, client: TestClient, db: Session):
        make_user(db)
        tx = make_transaction(db, TEST_PLAN_ID, make_account(db))
        assert _patch(client, tx, memo=" For Ada ").json()["memo"] == "For Ada"
        assert _patch(client, tx, amount=7000).json()["memo"] == "For Ada"
        assert _patch(client, tx, memo=None).json()["memo"] is None

    def test_switching_direction_changes_the_sign(self, client: TestClient, db: Session):
        make_user(db)
        tx = make_transaction(db, TEST_PLAN_ID, make_account(db), amount=-5000)
        body = _patch(client, tx, type="credit").json()
        assert (body["type"], body["amount"]) == ("credit", 5000)

    def test_the_banks_description_stays(self, client: TestClient, db: Session):
        make_user(db)
        account = make_account(db)
        bank = make_transaction(db, TEST_PLAN_ID, account, source="bank_alert")
        mine = make_transaction(db, TEST_PLAN_ID, account)
        assert _patch(client, bank, narration="Lunch").status_code == 422
        assert _patch(client, mine, narration="Lunch").json()["narration"] == "Lunch"

    def test_a_date_in_the_future_is_refused(self, client: TestClient, db: Session):
        make_user(db)
        tx = make_transaction(db, TEST_PLAN_ID, make_account(db))
        tomorrow = (clock.now() + timedelta(days=1)).isoformat()
        assert _patch(client, tx, date=tomorrow).status_code == 422

    def test_a_starting_balance_is_changed_by_reconciling(self, client: TestClient, db: Session):
        make_user(db)
        tx = make_transaction(
            db,
            TEST_PLAN_ID,
            make_account(db),
            amount=5000,
            tx_type="credit",
            narration="Starting balance",
        )
        assert _patch(client, tx, amount=9000).status_code == 422

    def test_a_new_amount_keeps_the_split_adding_up(self, client: TestClient, db: Session):
        make_user(db)
        group = make_group(db)
        food, fuel = make_category(db, group, name="Food"), make_category(db, group, name="Fuel")
        tx = make_transaction(db, TEST_PLAN_ID, make_account(db), amount=-10_000)
        lines = [{"category_id": food, "amount": 6000}, {"category_id": fuel, "amount": 4000}]
        client.post(f"{PLAN_URL}/transactions/{tx}/split", json={"splits": lines})
        body = _patch(client, tx, amount=12_000).json()
        assert sorted(line["amount"] for line in body["splits"]) == [6000, 6000]
        # An amount and its lines can change together, and still have to agree.
        lines[0]["amount"] = 9000
        assert _patch(client, tx, amount=14_000, splits=lines).status_code == 422
        body = _patch(client, tx, amount=13_000, splits=lines).json()
        assert sorted(line["amount"] for line in body["splits"]) == [4000, 9000]
        # So does leaving it without one, for Review.
        body = _patch(client, tx, category_id=None).json()
        assert (body["is_split"], body["splits"]) == (False, [])
        client.post(f"{PLAN_URL}/transactions/{tx}/split", json={"splits": lines})
        # Choosing one category ends the split.
        body = _patch(client, tx, category_id=food).json()
        assert (body["is_split"], body["splits"], body["category_id"]) == (False, [], food)


class TestManualTransaction:
    def test_create_debit_with_category(self, client: TestClient, db: Session):
        make_user(db)
        acct_id = make_account(db)
        gid = make_group(db)
        cid = make_category(db, gid)
        with patch("app.services.nudge_engine.evaluate_transaction_nudges"):
            resp = client.post(
                f"{PLAN_URL}/transactions/manual",
                json={
                    "account_id": acct_id,
                    "date": "2026-05-20T12:00:00Z",
                    "amount": 5000,
                    "narration": "Lunch",
                    "type": "debit",
                    "category_id": cid,
                },
            )
        assert resp.status_code == 201
        data = resp.json()
        assert data["type"] == "debit"
        assert data["amount"] < 0  # sign convention: debit is negative

    def test_create_credit_without_category(self, client: TestClient, db: Session):
        make_user(db)
        acct_id = make_account(db)
        resp = client.post(
            f"{PLAN_URL}/transactions/manual",
            json={
                "account_id": acct_id,
                "date": "2026-05-20T12:00:00Z",
                "amount": 50000,
                "narration": "Salary",
                "type": "credit",
            },
        )
        assert resp.status_code == 201
        assert resp.json()["amount"] > 0

    def test_only_the_account_and_amount_are_needed(self, client: TestClient, db: Session):
        make_user(db)
        account = make_account(db)
        resp = client.post(f"{PLAN_URL}/transactions/manual", json=_entry(account))
        assert resp.status_code == 201
        assert resp.json()["display_name"] == "Money out"
        waiting = client.get(f"{PLAN_URL}/transactions?to_review=true").json()
        assert [t["id"] for t in waiting["items"]] == [resp.json()["id"]]

    def test_one_without_a_description_shows_its_category(self, client: TestClient, db: Session):
        make_user(db)
        group = make_group(db)
        food, fuel = make_category(db, group, name="Food"), make_category(db, group, name="Fuel")
        url = f"{PLAN_URL}/transactions/manual"
        account = make_account(db)
        assert (
            client.post(url, json=_entry(account, category_id=food)).json()["display_name"]
            == "Food"
        )
        split = client.post(
            url,
            json=_entry(
                account,
                splits=[
                    {"category_id": food, "amount": 3000},
                    {"category_id": fuel, "amount": 2000},
                ],
            ),
        ).json()
        assert (split["display_name"], split["is_split"], len(split["splits"])) == (
            "Split",
            True,
            2,
        )

    def test_refuses_the_future_a_closed_account_and_split_income(
        self, client: TestClient, db: Session
    ):
        make_user(db)
        food = make_category(db, make_group(db))
        account = make_account(db)
        url = f"{PLAN_URL}/transactions/manual"
        tomorrow = (clock.now() + timedelta(days=1)).isoformat()
        assert client.post(url, json=_entry(account, date=tomorrow)).status_code == 422
        lines = [{"category_id": food, "amount": 2500}] * 2
        assert (
            client.post(url, json=_entry(account, type="credit", splits=lines)).status_code == 422
        )
        db.get(BankAccount, account).closed_at = clock.now()
        db.commit()
        assert client.post(url, json=_entry(account)).status_code == 422

    def test_a_description_is_remembered_for_the_next_one(self, client: TestClient, db: Session):
        make_user(db)
        treats = make_category(db, make_group(db), name="Treats")
        suggest = f"{PLAN_URL}/transactions/suggest-category?description=Suya spot"
        assert client.get(suggest).json() is None
        client.post(
            f"{PLAN_URL}/transactions/manual",
            json=_entry(make_account(db), narration="Suya spot", category_id=treats),
        )
        assert client.get(suggest).json()["category_id"] == treats

    def test_zero_amount_rejected(self, client: TestClient, db: Session):
        make_user(db)
        acct_id = make_account(db)
        gid = make_group(db)
        cid = make_category(db, gid)
        resp = client.post(
            f"{PLAN_URL}/transactions/manual",
            json={
                "account_id": acct_id,
                "date": "2026-05-20T12:00:00Z",
                "amount": 0,
                "narration": "Zero",
                "type": "debit",
                "category_id": cid,
            },
        )
        assert resp.status_code == 422

    def test_invalid_account_rejected(self, client: TestClient, db: Session):
        make_user(db)
        import uuid

        resp = client.post(
            f"{PLAN_URL}/transactions/manual",
            json={
                "account_id": str(uuid.uuid4()),
                "date": "2026-05-20T12:00:00Z",
                "amount": 5000,
                "narration": "Test",
                "type": "credit",
            },
        )
        assert resp.status_code == 422


class TestDeleteTransaction:
    def test_delete_existing(self, client: TestClient, db: Session):
        make_user(db)
        acct_id = make_account(db)
        tx_id = make_transaction(db, TEST_PLAN_ID, acct_id)
        resp = client.delete(f"{PLAN_URL}/transactions/{tx_id}")
        assert resp.status_code == 204

    def test_delete_not_found(self, client: TestClient, db: Session):
        make_user(db)
        import uuid

        resp = client.delete(f"{PLAN_URL}/transactions/{uuid.uuid4()}")
        assert resp.status_code == 404


class TestSplitTransaction:
    def test_split_transaction(self, client: TestClient, db: Session):
        make_user(db)
        acct_id = make_account(db)
        gid = make_group(db)
        cat1 = make_category(db, gid, name="Food")
        cat2 = make_category(db, gid, name="Transport")
        tx_id = make_transaction(
            db,
            TEST_PLAN_ID,
            acct_id,
            amount=-10000,
            category_id=cat1,
        )
        resp = client.post(
            f"{PLAN_URL}/transactions/{tx_id}/split",
            json={
                "splits": [
                    {"category_id": cat1, "amount": 6000},
                    {"category_id": cat2, "amount": 4000},
                ]
            },
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["is_split"] is True
        assert len(data["splits"]) == 2

    def test_split_wrong_sum_rejected(self, client: TestClient, db: Session):
        make_user(db)
        acct_id = make_account(db)
        gid = make_group(db)
        cat1 = make_category(db, gid, name="Food")
        cat2 = make_category(db, gid, name="Transport")
        tx_id = make_transaction(
            db,
            TEST_PLAN_ID,
            acct_id,
            amount=-10000,
        )
        resp = client.post(
            f"{PLAN_URL}/transactions/{tx_id}/split",
            json={
                "splits": [
                    {"category_id": cat1, "amount": 3000},
                    {"category_id": cat2, "amount": 4000},
                ]
            },
        )
        assert resp.status_code == 422

    def test_split_less_than_two_rejected(self, client: TestClient, db: Session):
        make_user(db)
        acct_id = make_account(db)
        gid = make_group(db)
        cat1 = make_category(db, gid)
        tx_id = make_transaction(
            db,
            TEST_PLAN_ID,
            acct_id,
            amount=-10000,
        )
        resp = client.post(
            f"{PLAN_URL}/transactions/{tx_id}/split",
            json={"splits": [{"category_id": cat1, "amount": 10000}]},
        )
        assert resp.status_code == 422

    def test_remove_split(self, client: TestClient, db: Session):
        make_user(db)
        acct_id = make_account(db)
        gid = make_group(db)
        cat1 = make_category(db, gid, name="Food")
        cat2 = make_category(db, gid, name="Transport")
        tx_id = make_transaction(
            db,
            TEST_PLAN_ID,
            acct_id,
            amount=-10000,
            category_id=cat1,
        )
        # Create split first
        client.post(
            f"{PLAN_URL}/transactions/{tx_id}/split",
            json={
                "splits": [
                    {"category_id": cat1, "amount": 6000},
                    {"category_id": cat2, "amount": 4000},
                ]
            },
        )
        # Remove split
        resp = client.delete(f"{PLAN_URL}/transactions/{tx_id}/split")
        assert resp.status_code == 200
        data = resp.json()
        assert data["is_split"] is False

    def test_remove_split_not_split_rejected(self, client: TestClient, db: Session):
        make_user(db)
        acct_id = make_account(db)
        tx_id = make_transaction(db, TEST_PLAN_ID, acct_id, amount=-10000)
        resp = client.delete(f"{PLAN_URL}/transactions/{tx_id}/split")
        assert resp.status_code == 422


class TestConfirmCategory:
    def test_confirm_category(self, client: TestClient, db: Session):
        make_user(db)
        acct_id = make_account(db)
        gid = make_group(db)
        cid = make_category(db, gid)
        tx_id = make_transaction(db, TEST_PLAN_ID, acct_id, amount=-5000, tx_type="debit")
        resp = client.post(
            f"{PLAN_URL}/transactions/{tx_id}/confirm-category",
            json={"category_id": cid},
        )
        assert resp.status_code == 200
        assert resp.json()["category_id"] == cid

    def test_confirm_debit_without_category_rejected(self, client: TestClient, db: Session):
        make_user(db)
        acct_id = make_account(db)
        tx_id = make_transaction(db, TEST_PLAN_ID, acct_id, amount=-5000, tx_type="debit")
        resp = client.post(
            f"{PLAN_URL}/transactions/{tx_id}/confirm-category",
            json={"category_id": None},
        )
        assert resp.status_code == 422
