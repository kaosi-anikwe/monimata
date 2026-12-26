# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Tests for transactions that repeat (app.services.recurring)."""

from __future__ import annotations

import uuid
from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core import clock
from app.models.bank_account import BankAccount
from app.models.recurring_rule import RecurringRule
from app.models.transaction import Transaction, TransactionSplit
from app.services.balances import balances
from app.services.budget_engine import Ledger
from app.services.recurring import due_after, generate_due_transactions, generate_for_rule
from app.services.statements import import_statement
from tests.conftest import (
    PLAN_URL,
    TEST_PLAN_ID,
    TEST_USER_ID,
    make_account,
    make_category,
    make_group,
    make_transaction,
    make_user,
)
from tests.test_alerts import _opay, _send
from tests.test_statements import _row, _statement

URL = f"{PLAN_URL}/transactions"


def _repeating(
    db: Session,
    account: str,
    first: date = date(2026, 5, 1),
    frequency: str = "monthly",
    ends_on: date | None = None,
    **kw,
) -> RecurringRule:
    """A transaction on ``first`` that repeats, with none of the later ones yet."""
    tx = db.get(
        Transaction, make_transaction(db, TEST_PLAN_ID, account, date=clock.day_start(first), **kw)
    )
    assert tx is not None
    rule = RecurringRule(
        plan_id=TEST_PLAN_ID,
        frequency=frequency,
        starts_on=first,
        next_due=due_after(frequency, first, first),
        ends_on=ends_on,
    )
    db.add(rule)
    db.flush()
    tx.recurrence_id = rule.id
    db.commit()
    return rule


def _all(db: Session, rule_id: str | None = None) -> list[Transaction]:
    db.expire_all()
    query = db.query(Transaction)
    if rule_id is not None:
        query = query.filter(Transaction.recurrence_id == rule_id)
    return query.order_by(Transaction.date, Transaction.amount).all()


def _days(txs: list[Transaction]) -> list[date]:
    return [clock.local_date(t.date) for t in txs]


@pytest.mark.parametrize(
    ("frequency", "start", "after", "due"),
    [
        ("daily", date(2026, 5, 1), date(2026, 5, 9), date(2026, 5, 10)),
        ("weekly", date(2026, 5, 1), date(2026, 5, 8), date(2026, 5, 15)),
        ("biweekly", date(2026, 5, 1), date(2026, 5, 16), date(2026, 5, 29)),
        ("monthly", date(2026, 1, 31), date(2026, 1, 31), date(2026, 2, 28)),
        ("monthly", date(2026, 1, 31), date(2026, 2, 28), date(2026, 3, 31)),
        ("monthly", date(2026, 1, 15), date(2026, 3, 14), date(2026, 3, 15)),
        ("yearly", date(2024, 2, 29), date(2027, 2, 28), date(2028, 2, 29)),
        ("yearly", date(2026, 5, 1), date(2027, 4, 1), date(2027, 5, 1)),
    ],
)
def test_the_schedule_counts_from_its_first_day(
    frequency: str, start: date, after: date, due: date
):
    assert due_after(frequency, start, after) == due


class TestAddingWhatIsDue:
    def test_catches_up_once(self, db: Session):
        make_user(db)
        account = make_account(db)
        rule = _repeating(db, account)
        assert generate_due_transactions(db, date(2026, 7, 15)) == 2
        assert generate_due_transactions(db, date(2026, 7, 15)) == 0
        found = _all(db, rule.id)
        assert _days(found) == [date(2026, 5, 1), date(2026, 6, 1), date(2026, 7, 1)]
        assert [t.from_repeat for t in found] == [False, True, True]
        assert rule.next_due == date(2026, 8, 1)
        assert balances(db, [account]) == {account: -15_000}

    def test_copies_the_latest(self, db: Session):
        make_user(db)
        group = make_group(db)
        food, fun = make_category(db, group), make_category(db, group, name="Fun")
        rule = _repeating(db, make_account(db), category_id=food, narration="Netflix")
        generate_due_transactions(db, date(2026, 6, 1))
        changed = _all(db, rule.id)[-1]
        changed.amount, changed.category_id, changed.memo = -7000, fun, "family plan"
        db.commit()
        generate_due_transactions(db, date(2026, 7, 1))
        new = _all(db, rule.id)[-1]
        assert (new.amount, new.category_id, new.memo) == (-7000, fun, "family plan")
        assert new.narration == "Netflix"
        july = Ledger.load(db, TEST_PLAN_ID).category(fun, date(2026, 7, 1))
        assert july.activity == -7000

    def test_copies_a_split(self, db: Session):
        make_user(db)
        group = make_group(db)
        food, fun = make_category(db, group), make_category(db, group, name="Fun")
        rule = _repeating(db, make_account(db))
        first = _all(db, rule.id)[0]
        first.is_split = True
        first.splits = [
            TransactionSplit(category_id=food, amount=2000),
            TransactionSplit(category_id=fun, amount=3000, memo="cinema"),
        ]
        db.commit()
        generate_due_transactions(db, date(2026, 6, 1))
        new = _all(db, rule.id)[-1]
        assert new.is_split
        assert {(s.category_id, s.amount, s.memo) for s in new.splits} == {
            (food, 2000, None),
            (fun, 3000, "cinema"),
        }

    def test_ends(self, db: Session):
        make_user(db)
        rule_id = _repeating(db, make_account(db), ends_on=date(2026, 7, 1)).id
        assert generate_due_transactions(db, date(2026, 10, 1)) == 2
        assert db.get(RecurringRule, rule_id) is None
        assert len(_all(db)) == 3

    def test_stops_with_nothing_to_copy(self, db: Session):
        make_user(db)
        rule = _repeating(db, make_account(db))
        db.delete(_all(db, rule.id)[0])
        db.commit()
        assert generate_due_transactions(db, date(2026, 10, 1)) == 0
        assert db.query(RecurringRule).count() == 0

    def test_one_that_fails_does_not_stop_the_others(self, db: Session, monkeypatch):
        from app.services import recurring

        make_user(db)
        account = make_account(db)
        bad, good = _repeating(db, account), _repeating(db, account)
        real = recurring.generate_for_rule
        bad_id = bad.id

        def flaky(session, rule, today):
            if rule.id == bad_id:
                raise RuntimeError
            return real(session, rule, today)

        monkeypatch.setattr(recurring, "generate_for_rule", flaky)
        # The tests share one transaction, which a rollback would undo.
        monkeypatch.setattr(db, "rollback", lambda: None)
        assert generate_due_transactions(db, date(2026, 6, 1)) == 1
        assert len(_all(db, good.id)) == 2


def test_a_copy_is_with_the_same_merchant(db: Session):
    """The bank's words are read for who it was with, and typed ones aren't. A
    copy is MoniMata's own, but its description can be the bank's."""
    make_user(db)
    rule = _repeating(
        db, make_account(db), narration="NIP/ACME LTD/SALARY", source="statement", tx_type="credit"
    )
    generate_for_rule(db, rule, date(2026, 7, 2))
    db.commit()
    first, *copies = _all(db, rule.id)
    assert first.merchant == "acme ltd salary"
    assert [t.merchant for t in copies] == ["acme ltd salary"] * 2
    assert {t.display_name for t in (first, *copies)} == {"Acme LTD Salary"}


class TestSettingARepeat:
    def _add(self, client: TestClient, account: str, day: date, **over) -> dict:
        resp = client.post(
            f"{URL}/manual",
            json={
                "account_id": account,
                "date": clock.day_start(day).isoformat(),
                "amount": 5000,
                "type": "debit",
                **over,
            },
        )
        assert resp.status_code == 201, resp.text
        return resp.json()

    def test_while_adding(self, client: TestClient, db: Session):
        make_user(db)
        today = clock.today()
        body = self._add(client, make_account(db), today, repeat={"frequency": "weekly"})
        assert body["repeat"] == {
            "frequency": "weekly",
            "next_due": (today + timedelta(days=7)).isoformat(),
            "ends_on": None,
            "only_one": True,
        }
        assert len(_all(db)) == 1

    def test_leaves_past_days_and_adds_today(self, client: TestClient, db: Session):
        make_user(db)
        today = clock.today()
        first = today - timedelta(days=21)
        self._add(client, make_account(db), first, repeat={"frequency": "weekly"})
        assert _days(_all(db)) == [first, today]

    def test_changes_from_the_latest_and_stops(self, client: TestClient, db: Session):
        make_user(db)
        today = clock.today()
        body = self._add(client, make_account(db), today, repeat={"frequency": "daily"})
        url = f"{URL}/{body['id']}/repeat"
        end = today + timedelta(days=30)
        changed = client.put(url, json={"frequency": "biweekly", "ends_on": end.isoformat()})
        assert changed.json()["repeat"] == {
            "frequency": "biweekly",
            "next_due": (today + timedelta(days=14)).isoformat(),
            "ends_on": end.isoformat(),
            "only_one": True,
        }
        assert db.query(RecurringRule).count() == 1
        assert client.delete(url).json()["repeat"] is None
        assert db.query(RecurringRule).count() == 0
        assert len(_all(db)) == 1

    def test_refuses_an_end_before_the_next(self, client: TestClient, db: Session):
        make_user(db)
        today = clock.today()
        body = self._add(client, make_account(db), today)
        resp = client.put(
            f"{URL}/{body['id']}/repeat",
            json={"frequency": "weekly", "ends_on": (today + timedelta(days=6)).isoformat()},
        )
        assert resp.status_code == 422
        assert "before the next one" in resp.json()["detail"]
        assert db.query(RecurringRule).count() == 0

    def test_deleting_one_keeps_or_stops_the_repeat(self, client: TestClient, db: Session):
        make_user(db)
        rule = _repeating(db, make_account(db))
        generate_due_transactions(db, date(2026, 7, 1))
        _, second, third = [t.id for t in _all(db, rule.id)]
        assert client.get(f"{URL}/{second}").json()["repeat"]["only_one"] is False
        client.delete(f"{URL}/{third}")
        assert db.query(RecurringRule).count() == 1
        client.delete(f"{URL}/{second}", params={"stop_repeat": True})
        assert db.query(RecurringRule).count() == 0
        assert len(_all(db)) == 1

    def test_closing_its_account_stops_it(self, client: TestClient, db: Session):
        make_user(db)
        account = make_account(db)
        _repeating(db, account)
        kept = _repeating(db, make_account(db, bank_slug="gtbank")).id
        resp = client.post(f"{PLAN_URL}/accounts/{account}/close", json={"adjust": True})
        assert resp.status_code == 200, resp.text
        assert [r.id for r in db.query(RecurringRule).all()] == [kept]


class TestTheBank:
    """An OPay alert says 20 December 2026."""

    def _opay_account(self, db: Session) -> str:
        make_user(db)
        return make_account(db, bank_slug="opay", account_number="8012345678")

    def test_an_alert_takes_a_repeats_place(self, client: TestClient, db: Session):
        account = self._opay_account(db)
        cat = make_category(db, make_group(db))
        rule_id = _repeating(
            db, account, date(2026, 11, 18), amount=-5_000_000, narration="Rent", category_id=cat
        ).id
        generate_due_transactions(db, date(2026, 12, 18))
        assert _send(client, _opay("5,000.00", "1,000.00", "R1"))["status"] == "ok"
        assert _send(client, _opay("5,000.00", "1,000.00", "R1"))["status"] == "skipped"
        _, paid = _all(db)
        assert (paid.source, paid.from_repeat, paid.recurrence_id) == ("bank_alert", False, rule_id)
        assert (paid.narration, paid.category_id) == ("Rent", cat)
        assert paid.balance_after == 1_000_000
        assert clock.local_date(paid.date) == date(2026, 12, 20)
        # A second payment of the same amount is its own.
        _send(client, _opay("5,000.00", "0.00", "R2"))
        assert len(_all(db)) == 3

    def test_an_alert_days_away_is_its_own(self, client: TestClient, db: Session):
        account = self._opay_account(db)
        _repeating(db, account, date(2026, 11, 16), amount=-5_000_000)
        generate_due_transactions(db, date(2026, 12, 16))
        _send(client, _opay("5,000.00", "1,000.00", "R1"))
        assert len(_all(db)) == 3

    def test_a_payment_that_came_first_is_used(self, client: TestClient, db: Session):
        account = self._opay_account(db)
        cat = make_category(db, make_group(db))
        rule = _repeating(db, account, date(2026, 11, 22), amount=-5_000_000, category_id=cat)
        _send(client, _opay("5,000.00", "1,000.00", "R1"))
        generate_due_transactions(db, date(2026, 12, 22))
        _, paid = _all(db, rule.id)
        assert (paid.source, paid.category_id) == ("bank_alert", cat)
        assert len(_all(db)) == 2
        assert rule.next_due == date(2027, 1, 22)

    def test_another_payment_of_the_same_amount_is_not_it(self, client: TestClient, db: Session):
        account = self._opay_account(db)
        other = make_category(db, make_group(db))
        rule = _repeating(db, account, date(2026, 11, 22), amount=-5_000_000, narration="Netflix")
        _send(client, _opay("5,000.00", "1,000.00", "R1"))  # to Sade Okoye
        generate_due_transactions(db, date(2026, 12, 22))
        assert [t.source for t in _all(db, rule.id)] == ["manual", "manual"]
        # Nor is one from another merchant, when the repeat came first.
        _send(client, _opay("5,000.00", "0.00", "R2", name="KFC LEKKI"))
        assert _all(db, rule.id)[-1].from_repeat
        _send(client, _opay("5,000.00", "0.00", "R3", name="NETFLIX"))
        paid = _all(db, rule.id)[-1]
        assert (paid.external_ref, paid.narration, paid.from_repeat) == ("R3", "Netflix", False)

        # Nor one the user filed elsewhere.
        rent = _repeating(db, account, date(2026, 11, 19), amount=-7_000_000, narration="Rent")
        make_transaction(
            db,
            TEST_PLAN_ID,
            account,
            amount=-7_000_000,
            category_id=other,
            date=clock.day_start(date(2026, 12, 18)),
            source="bank_alert",
        )
        generate_due_transactions(db, date(2026, 12, 19))
        assert _all(db, rent.id)[-1].from_repeat

    def test_a_statement_takes_a_repeats_place(self, db: Session):
        make_user(db)
        account = make_account(db)
        rule = _repeating(db, account, date(2026, 5, 2), narration="Rent")
        generate_due_transactions(db, date(2026, 6, 2))
        paid_at = clock.day_start(date(2026, 6, 5)) + timedelta(hours=9)
        import_statement(
            db, db.get(BankAccount, account), _statement(_row(-5, paid_at)), TEST_USER_ID
        )
        db.commit()
        _, paid = _all(db, rule.id)
        assert (paid.source, paid.locked, paid.from_repeat) == ("statement", True, False)
        assert (paid.narration, paid.date) == ("Rent", paid_at)
        assert len(_all(db)) == 2


class TestTransfers:
    def _add(self, client: TestClient, a: str, b: str, day: date, **over) -> dict:
        resp = client.post(
            f"{URL}/transfers",
            json={
                "from_account_id": a,
                "to_account_id": b,
                "amount": 5000,
                "date": clock.day_start(day).isoformat(),
                **over,
            },
        )
        assert resp.status_code == 201, resp.text
        return resp.json()

    def test_both_halves_repeat(self, client: TestClient, db: Session):
        make_user(db)
        a, b = make_account(db), make_account(db, bank_slug="gtbank")
        today = clock.today()
        body = self._add(client, a, b, today, repeat={"frequency": "daily"}, memo="save")
        other = client.get(f"{URL}/{body['other_half']['id']}").json()
        assert other["repeat"] == body["repeat"]

        assert generate_due_transactions(db, today + timedelta(days=1)) == 1
        new = _all(db)[-2:]
        assert [(t.account_id, t.amount, t.memo) for t in new] == [
            (a, -5000, "save"),
            (b, 5000, "save"),
        ]
        assert new[0].transfer_id == new[1].transfer_id != body["transfer_id"]
        assert all(t.recorded_half and t.from_repeat for t in new)
        assert balances(db, [a, b]) == {a: -10_000, b: 10_000}

    def test_marking_one_makes_the_next_a_transfer(self, client: TestClient, db: Session):
        make_user(db)
        a, b = make_account(db), make_account(db, bank_slug="gtbank")
        rule = _repeating(db, a)
        first = _all(db)[0].id
        assert client.post(f"{URL}/{first}/transfer", json={"account_id": b}).status_code == 200
        generate_due_transactions(db, date(2026, 6, 1))
        assert [t.account_id for t in _all(db, rule.id)] == [a, b, a, b]


class TestSendingTwice:
    def test_a_transaction(self, client: TestClient, db: Session):
        make_user(db)
        sent = {
            "id": str(uuid.uuid4()),
            "account_id": make_account(db),
            "date": clock.now().isoformat(),
            "amount": 5000,
            "type": "debit",
            "repeat": {"frequency": "monthly"},
        }
        first, second = (client.post(f"{URL}/manual", json=sent) for _ in range(2))
        assert first.json()["id"] == second.json()["id"] == sent["id"]
        assert (len(_all(db)), db.query(RecurringRule).count()) == (1, 1)

    def test_a_transfer_the_bank_had_half_of(self, client: TestClient, db: Session):
        make_user(db)
        a, b = make_account(db), make_account(db, bank_slug="gtbank")
        reported = make_transaction(db, TEST_PLAN_ID, a, amount=-5000, source="bank_alert")
        sent = {
            "id": str(uuid.uuid4()),
            "from_account_id": a,
            "to_account_id": b,
            "amount": 5000,
            "date": clock.now().isoformat(),
        }
        first, second = (client.post(f"{URL}/transfers", json=sent) for _ in range(2))
        assert first.json()["id"] == second.json()["id"] == reported
        assert first.json()["transfer_id"] == sent["id"]
        assert len(_all(db)) == 2

    def test_a_changed_copy_replaces_the_one_that_arrived(self, client: TestClient, db: Session):
        make_user(db)
        a, b = make_account(db), make_account(db, bank_slug="gtbank")
        first, second, third = (str(uuid.uuid4()) for _ in range(3))
        now = clock.now().isoformat()
        entry = {"account_id": a, "date": now, "amount": 5000, "type": "debit"}
        client.post(f"{URL}/manual", json={"id": first, "repeat": {"frequency": "daily"}, **entry})
        moved = {
            "id": second,
            "replaces": [first],
            "from_account_id": a,
            "to_account_id": b,
            "amount": 6000,
            "date": now,
        }
        assert client.post(f"{URL}/transfers", json=moved).status_code == 201
        assert [t.amount for t in _all(db)] == [-6000, 6000]
        assert db.query(RecurringRule).count() == 0
        # The second never arrived as far as the app knows, nor the first.
        again = {"id": third, "replaces": [first, second], **entry}
        assert client.post(f"{URL}/manual", json=again).status_code == 201
        assert [(t.id, t.amount) for t in _all(db)] == [(third, -5000)]


def test_the_report_of_what_repeats(client: TestClient, db: Session):
    make_user(db)
    a, b = make_account(db), make_account(db, bank_slug="gtbank")
    monthly = _repeating(db, a, narration="Rent", amount=-9000)
    _repeating(db, a, frequency="yearly", tx_type="credit", amount=12_000)
    moved = _repeating(db, a, date(2026, 5, 9))
    tx = _all(db, moved.id)[0].id
    client.post(f"{URL}/{tx}/transfer", json={"account_id": b})

    body = client.get(f"{PLAN_URL}/reports/repeats").json()
    assert (body["out_a_month"], body["in_a_month"]) == (9000, 1000)
    assert [r["type"] for r in body["repeats"]] == ["debit", "transfer", "credit"]
    assert body["repeats"][0]["transaction_id"] == _all(db, monthly.id)[0].id
