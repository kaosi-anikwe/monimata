"""Tests for recurring-transaction generation (app.services.recurring)."""

from __future__ import annotations

import uuid
from datetime import date

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.bank_account import BankAccount
from app.models.budget import BudgetMonth
from app.models.recurring_rule import RecurringRule
from app.models.transaction import Transaction
from app.services.recurring import (
    generate_due_transactions,
    generate_for_rule,
    today_in_lagos,
)
from tests.conftest import (
    TEST_USER_ID,
    make_account,
    make_category,
    make_group,
    make_user,
)


def _rule(db: Session, account_id: str, **kwargs) -> RecurringRule:
    rule = RecurringRule(
        id=str(uuid.uuid4()),
        user_id=TEST_USER_ID,
        frequency=kwargs.get("frequency", "monthly"),
        interval=kwargs.get("interval", 1),
        day_of_month=kwargs.get("day_of_month"),
        next_due=kwargs.get("next_due", date(2026, 6, 1)),
        ends_on=kwargs.get("ends_on"),
        is_active=kwargs.get("is_active", True),
        template={
            "account_id": account_id,
            "amount": kwargs.get("amount", -5000),
            "narration": "Netflix",
            "type": "debit",
            "category_id": kwargs.get("category_id"),
        },
    )
    db.add(rule)
    db.commit()
    return rule


def _generated(db: Session, rule: RecurringRule) -> list[Transaction]:
    return (
        db.query(Transaction)
        .filter(Transaction.recurrence_id == rule.id)
        .order_by(Transaction.date)
        .all()
    )


class TestGenerateForRule:
    def test_catches_up_every_missed_occurrence(self, db: Session):
        make_user(db)
        rule = _rule(db, make_account(db, balance=100000))

        created = generate_for_rule(db, rule, date(2026, 8, 15))
        db.commit()

        assert created == 3
        assert [t.date.date() for t in _generated(db, rule)] == [
            date(2026, 6, 1),
            date(2026, 7, 1),
            date(2026, 8, 1),
        ]
        assert rule.next_due == date(2026, 9, 1)

    def test_running_twice_creates_nothing_new(self, db: Session):
        make_user(db)
        rule = _rule(db, make_account(db))
        generate_for_rule(db, rule, date(2026, 8, 15))
        assert generate_for_rule(db, rule, date(2026, 8, 15)) == 0
        assert len(_generated(db, rule)) == 3

    def test_moves_the_account_balance(self, db: Session):
        make_user(db)
        account_id = make_account(db, balance=100000)
        rule = _rule(db, account_id, amount=-5000)
        generate_for_rule(db, rule, date(2026, 7, 1))
        db.commit()
        assert db.get(BankAccount, account_id).balance == 90000

    def test_categorised_occurrence_counts_toward_activity_once(self, db: Session):
        make_user(db)
        category_id = make_category(db, make_group(db))
        rule = _rule(db, make_account(db), amount=-5000, category_id=category_id)
        generate_for_rule(db, rule, date(2026, 6, 1))
        db.commit()

        bm = (
            db.query(BudgetMonth)
            .filter(
                BudgetMonth.category_id == category_id,
                BudgetMonth.month == date(2026, 6, 1),
            )
            .one()
        )
        db.refresh(bm)
        assert bm.activity == -5000

    def test_stops_and_deactivates_after_ends_on(self, db: Session):
        make_user(db)
        rule = _rule(db, make_account(db), ends_on=date(2026, 7, 15))
        assert generate_for_rule(db, rule, date(2026, 10, 1)) == 2
        assert rule.is_active is False

    def test_last_day_of_month(self, db: Session):
        make_user(db)
        rule = _rule(db, make_account(db), next_due=date(2026, 1, 31), day_of_month=0)
        generate_for_rule(db, rule, date(2026, 3, 31))
        assert [t.date.date() for t in _generated(db, rule)] == [
            date(2026, 1, 31),
            date(2026, 2, 28),
            date(2026, 3, 31),
        ]

    def test_inactive_rule_is_skipped(self, db: Session):
        make_user(db)
        rule = _rule(db, make_account(db), is_active=False)
        assert generate_for_rule(db, rule, date(2026, 8, 15)) == 0


class TestGenerateDueTransactions:
    def test_generates_for_due_rules_only(self, db: Session):
        make_user(db)
        account_id = make_account(db)
        due = _rule(db, account_id, next_due=date(2026, 6, 1))
        later = _rule(db, account_id, next_due=date(2026, 9, 1))
        paused = _rule(db, account_id, is_active=False)

        assert generate_due_transactions(db, date(2026, 6, 10)) == 1
        assert len(_generated(db, due)) == 1
        assert _generated(db, later) == []
        assert _generated(db, paused) == []


class TestRoutesGenerateAtOnce:
    def test_rule_due_today_creates_its_transaction(self, client: TestClient, db: Session):
        make_user(db)
        account_id = make_account(db)
        today = today_in_lagos()

        resp = client.post(
            "/recurring-rules",
            json={
                "frequency": "monthly",
                "interval": 1,
                "next_due": today.isoformat(),
                "template": {
                    "account_id": account_id,
                    "amount": -10000,
                    "narration": "Netflix",
                    "type": "debit",
                },
            },
        )

        assert resp.status_code == 201
        rule = db.get(RecurringRule, resp.json()["id"])
        assert [t.date.date() for t in _generated(db, rule)] == [today]
        assert rule.next_due > today

    def test_resuming_a_paused_rule_catches_up(self, client: TestClient, db: Session):
        make_user(db)
        rule = _rule(db, make_account(db), is_active=False, next_due=today_in_lagos())

        resp = client.patch(f"/recurring-rules/{rule.id}", json={"is_active": True})

        assert resp.status_code == 200
        assert len(_generated(db, rule)) == 1
