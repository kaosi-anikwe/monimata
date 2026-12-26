# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Tests for the nudge engine: who gets a push, in what voice, on whose clock,
and which rules run for a plan's currency."""

from __future__ import annotations

import logging
import uuid
from datetime import UTC, datetime, timedelta
from unittest.mock import patch
from zoneinfo import ZoneInfo

import pytest
from sqlalchemy.orm import Session

from app.core import clock
from app.services.nudge_engine import (
    _is_quiet_hours,
    compares_money,
    create_nudge,
    deliver_queued,
    evaluate_transaction_nudges,
    runs_in,
    send_receipt_duplicate_push,
    user_zone,
)
from app.services.update_copy import pick_template
from tests.conftest import (
    TEST_PLAN_ID,
    TEST_USER_ID,
    make_account,
    make_budget_month,
    make_category,
    make_group,
    make_transaction,
    make_user,
    subscribe,
)

SEND = "app.services.push_service.send_push_notifications"
LOAD_RULES = "app.core.redis_client.load_rules_for_evt"
AWAKE = {"quiet_hours_start": "00:00", "quiet_hours_end": "00:00"}


def _user(db: Session, **settings):
    from app.models.user import User

    make_user(db)
    user = db.get(User, TEST_USER_ID)
    user.nudge_settings = {**(user.nudge_settings or {}), **AWAKE, **settings}
    db.commit()
    return user


def _phone(db: Session, token: str, zone: str = "Africa/Lagos", seen: int = 0):
    from app.models.push_device import PushDevice

    db.add(
        PushDevice(
            token=token,
            user_id=TEST_USER_ID,
            platform="android",
            time_zone=zone,
            last_seen_at=datetime(2026, 12, 1, seen, tzinfo=UTC),
        )
    )
    db.commit()


class TestQuietHours:
    def test_across_midnight(self):
        ns = {"quiet_hours_start": "23:00", "quiet_hours_end": "07:00"}
        lagos = ZoneInfo("Africa/Lagos")
        assert _is_quiet_hours(ns, lagos, datetime(2026, 12, 1, 23, 30, tzinfo=lagos))
        assert _is_quiet_hours(ns, lagos, datetime(2026, 12, 1, 6, 59, tzinfo=lagos))
        assert not _is_quiet_hours(ns, lagos, datetime(2026, 12, 1, 7, 0, tzinfo=lagos))

    def test_on_the_users_clock(self):
        # 22:30 UTC is 23:30 in Lagos (quiet) but 17:30 in New York (not).
        ns = {"quiet_hours_start": "23:00", "quiet_hours_end": "07:00"}
        at = datetime(2026, 12, 1, 22, 30, tzinfo=UTC)
        assert _is_quiet_hours(ns, ZoneInfo("Africa/Lagos"), at)
        assert not _is_quiet_hours(ns, ZoneInfo("America/New_York"), at)

    def test_same_start_and_end_means_none(self):
        assert not _is_quiet_hours(AWAKE, ZoneInfo("Africa/Lagos"))


class TestUserZone:
    def test_the_most_recently_seen_phone(self, db: Session):
        user = _user(db)
        _phone(db, "ExponentPushToken[old]", "Europe/London", seen=1)
        _phone(db, "ExponentPushToken[new]", "America/New_York", seen=2)
        db.refresh(user)
        assert user_zone(user) == ZoneInfo("America/New_York")

    def test_lagos_without_a_phone(self, db: Session):
        assert user_zone(_user(db)) == ZoneInfo("Africa/Lagos")


class TestPush:
    def test_every_phone_and_forget_the_gone(self, db: Session):
        from app.models.push_device import PushDevice

        user = _user(db)
        _phone(db, "ExponentPushToken[a]")
        _phone(db, "ExponentPushToken[b]")
        db.refresh(user)

        with patch(SEND, return_value=["ExponentPushToken[b]"]) as send:
            nudge = create_nudge(db, user, "nudge", "Title", "Body", {"screen": "budget"})

        [messages] = send.call_args.args
        assert sorted(m["to"] for m in messages) == [
            "ExponentPushToken[a]",
            "ExponentPushToken[b]",
        ]
        message = messages[0]
        assert (message["title"], message["body"]) == ("Title", "Body")
        assert message["channelId"] == "nudges"
        assert message["data"]["nudge_id"] == nudge.id
        assert message["data"]["user_id"] == TEST_USER_ID
        assert message["data"]["kind"] == "nudge"
        assert [d.token for d in db.query(PushDevice).all()] == ["ExponentPushToken[a]"]

    def test_updates_in_their_own_channel(self, db: Session):
        user = _user(db)
        _phone(db, "ExponentPushToken[a]")
        db.refresh(user)
        with patch(SEND, return_value=[]) as send:
            create_nudge(db, user, "statement_received", "T", "B", {})
        assert send.call_args.args[0][0]["channelId"] == "updates"

    def test_a_phone_that_hides_amounts_gets_them_blanked(self, db: Session):
        from app.models.push_device import PushDevice

        user = _user(db)
        _phone(db, "ExponentPushToken[a]")
        db.query(PushDevice).update({"hide_amounts": True})
        db.commit()
        db.refresh(user)
        with patch(SEND, return_value=[]) as send:
            nudge = create_nudge(db, user, "nudge", "90% spent", "₦4,500.00 of ₦5,000.00.", {})
        [message] = send.call_args.args[0]
        assert (message["title"], message["body"]) == ("90% spent", "₦•••••• of ₦••••••.")
        # The app hides amounts by itself.
        assert nudge.message == "₦4,500.00 of ₦5,000.00."

    def test_updates_switch_stops_only_the_push(self, db: Session):
        user = _user(db, updates_push=False)
        _phone(db, "ExponentPushToken[a]")
        db.refresh(user)
        with patch(SEND) as send:
            update = create_nudge(db, user, "statement_received", "T", "B", {})
        send.assert_not_called()
        assert update.id is not None and update.delivered_at is not None

    def test_quiet_hours_keep_it_for_later(self, db: Session):
        user = _user(db, quiet_hours_start="00:00", quiet_hours_end="23:59")
        _phone(db, "ExponentPushToken[a]")
        db.refresh(user)
        with patch(SEND) as send:
            nudge = create_nudge(db, user, "nudge", "T", "B", {})
        send.assert_not_called()
        assert nudge.delivered_at is None

        user.nudge_settings = {**user.nudge_settings, **AWAKE}
        db.commit()
        with patch(SEND, return_value=[]) as send:
            assert deliver_queued(db) == {TEST_USER_ID}
        send.assert_called_once()
        db.refresh(nudge)
        assert nudge.delivered_at is not None

    def test_a_plan_that_locks_meanwhile_sends_only_updates(self, db: Session):
        user = _user(db, quiet_hours_start="00:00", quiet_hours_end="23:59")
        _phone(db, "ExponentPushToken[a]")
        db.refresh(user)
        create_nudge(db, user, "nudge", "Nudge", "B", {}, plan_id=TEST_PLAN_ID)
        create_nudge(db, user, "plan_lapsed", "Update", "B", {}, plan_id=TEST_PLAN_ID)
        subscribe(db, TEST_USER_ID, days=-1)
        user.nudge_settings = {**user.nudge_settings, **AWAKE}
        db.commit()
        with patch(SEND, return_value=[]) as send:
            deliver_queued(db)
        assert [m["title"] for call in send.call_args_list for m in call.args[0]] == ["Update"]

    def test_daily_limit_lists_the_nudge_without_a_push(self, db: Session, _mock_redis):
        user = _user(db, fatigue_limit=3)
        _phone(db, "ExponentPushToken[a]")
        db.refresh(user)
        _mock_redis.incr.return_value = 4  # the fourth nudge push today
        with patch(SEND) as send:
            nudge = create_nudge(db, user, "nudge", "T", "B", {})
        send.assert_not_called()
        assert nudge.delivered_at is not None
        [key] = {c.args[0] for c in _mock_redis.incr.call_args_list}
        assert key.startswith(f"rl:nudge_push:{TEST_USER_ID}:")

    def test_updates_dont_count_toward_the_daily_limit(self, db: Session, _mock_redis):
        user = _user(db, fatigue_limit=1)
        _phone(db, "ExponentPushToken[a]")
        db.refresh(user)
        _mock_redis.incr.return_value = 9
        with patch(SEND, return_value=[]) as send:
            create_nudge(db, user, "statement_received", "T", "B", {})
        send.assert_called_once()
        _mock_redis.incr.assert_not_called()

    def test_daily_limit_holds_after_quiet_hours(self, db: Session, _mock_redis):
        user = _user(db, quiet_hours_start="00:00", quiet_hours_end="23:59", fatigue_limit=1)
        _phone(db, "ExponentPushToken[a]")
        db.refresh(user)
        with patch(SEND):
            create_nudge(db, user, "nudge", "First", "B", {})
            create_nudge(db, user, "nudge", "Second", "B", {})
        user.nudge_settings = {**user.nudge_settings, **AWAKE}
        db.commit()
        _mock_redis.incr.side_effect = [1, 2]
        with patch(SEND, return_value=[]) as send:
            deliver_queued(db)
        assert [c.args[0][0]["title"] for c in send.call_args_list] == ["First"]


class TestUpdates:
    def test_in_the_users_voice(self, db: Session):
        user = _user(db, language="pidgin")
        update = send_receipt_duplicate_push(db, user, 5_000_000, "tx-1", plan_id=TEST_PLAN_ID)
        assert update.trigger_type == "receipt_duplicate"
        assert update.plan_id == TEST_PLAN_ID
        assert update.message == "The ₦5,000.00 for that receipt don already dey here."
        assert update.context["screen"] == "transaction"
        assert update.context["transaction_id"] == "tx-1"

    @pytest.mark.parametrize(("asked", "pushed"), [(True, 1), (False, 0)])
    def test_an_answer_goes_at_night_and_with_updates_off(
        self, db: Session, asked: bool, pushed: int
    ):
        user = _user(db, quiet_hours_start="00:00", quiet_hours_end="23:59", updates_push=False)
        _phone(db, "ExponentPushToken[a]")
        with patch(SEND, return_value=[]) as send:
            create_nudge(db, user, "receipt_failed", "T", "B", {}, asked=asked)
        assert send.call_count == pushed


class TestTemplates:
    def test_voice_with_formal_fallback(self):
        tmpls = {"formal": ["F"], "pidgin": ["P"]}
        assert pick_template(tmpls, "pidgin") == ["P"]
        assert pick_template(tmpls, "formal") == ["F"]
        assert pick_template({"formal": ["F"], "pidgin": []}, "pidgin") == ["F"]

    def test_a_list_is_formal(self):
        assert pick_template(["old"], "pidgin") == ["old"]


class TestCurrency:
    MONEY = {"op": "AND", "rules": [{"fact": "tx.amt", "op": "lte", "val": -50_000_000}]}
    RATIO = {"op": "AND", "rules": [{"fact": "cat.spend_pct", "op": "gte", "val": 0.8}]}

    def test_compares_money(self):
        assert compares_money(self.MONEY)
        assert not compares_money(self.RATIO)
        nested = {"op": "OR", "rules": [self.RATIO, {"op": "AND", "rules": self.MONEY["rules"]}]}
        assert compares_money(nested)
        count_amounts = {
            "op": "AND",
            "rules": [
                {
                    "fact": "hist.txs",
                    "op": "count_where",
                    "val": {
                        "filter": {"fact": "tx.amt", "op": "lte", "val": -1000},
                        "cond": {"op": "gte", "val": 3},
                    },
                }
            ],
        }
        assert compares_money(count_amounts)

    def test_runs_in(self):
        naira_money = {"currency": "NGN", "conds": self.MONEY}
        naira_ratio = {"currency": "NGN", "conds": self.RATIO}
        assert runs_in(naira_money, "NGN")
        assert not runs_in(naira_money, "USD")
        assert runs_in(naira_ratio, "USD")
        # Rules cached before rules carried a currency were written in naira.
        assert not runs_in({"conds": self.MONEY}, "USD")


class TestEvaluate:
    RULE = {
        "id": "00000000-0000-0000-0000-000000000001",
        "slug": "big_spend",
        "title": "Big spend",
        "gid": "spend_alerts",
        "active": True,
        "evts": ["debit_uncat"],
        "days_back": 0,
        "currency": "NGN",
        "conds": {"op": "AND", "rules": [{"fact": "tx.amt", "op": "lte", "val": -50_000_000}]},
        "action": {
            "tmpls": {"formal": ["{tx.amt} went out."], "pidgin": ["{tx.amt} don comot."]},
            "screen": "transactions",
        },
    }

    def _debit(self, db: Session):
        from app.models.nudge_rule import NudgeRule
        from app.models.transaction import Transaction

        rule = {k: v for k, v in self.RULE.items() if k != "id"}
        db.add(NudgeRule(id=self.RULE["id"], **rule))

        account = make_account(db)
        tx_id = make_transaction(db, TEST_PLAN_ID, account, amount=-60_000_000)
        return db.get(Transaction, tx_id)

    def _nudges(self, db: Session):
        from app.models.nudge import Nudge

        return db.query(Nudge).filter(Nudge.trigger_type == "nudge").all()

    def test_fires_in_the_users_voice_for_the_plan(self, db: Session):
        _user(db, language="pidgin")
        tx = self._debit(db)
        with patch(LOAD_RULES, return_value=[self.RULE]):
            evaluate_transaction_nudges(db, tx)
        [nudge] = self._nudges(db)
        assert nudge.message == "₦60,000.00 don comot."
        assert nudge.plan_id == TEST_PLAN_ID

    def test_not_about_a_locked_plan(self, db: Session):
        _user(db)
        tx = self._debit(db)
        subscribe(db, TEST_USER_ID, days=-1)
        with patch(LOAD_RULES, return_value=[self.RULE]):
            evaluate_transaction_nudges(db, tx)
        assert self._nudges(db) == []

    def test_a_rule_counts_only_its_own_days(self, db: Session):
        """A rule about today isn't misled by another that looks back a month."""

        def counting(slug: str, days: int, at_least: int) -> dict:
            debits = {"fact": "tx.type", "op": "eq", "val": "debit"}
            count = {"filter": debits, "cond": {"op": "gte", "val": at_least}}
            return {
                **self.RULE,
                "slug": slug,
                "days_back": days,
                "conds": {
                    "op": "AND",
                    "rules": [{"fact": "hist.txs", "op": "count_where", "val": count}],
                },
                "action": {
                    "tmpls": {"formal": [slug + ": {hist.match_count}"]},
                    "screen": "transactions",
                },
            }

        _user(db, language="formal")
        tx = self._debit(db)
        now = datetime.now(UTC)
        for days_ago in (0, 0, 5, 6, 7):
            make_transaction(
                db, TEST_PLAN_ID, tx.account_id, amount=-1_000, date=now - timedelta(days=days_ago)
            )
        busy, month = counting("busy_day", 1, 3), counting("busy_month", 30, 5)
        with patch(LOAD_RULES, return_value=[busy, month]):
            evaluate_transaction_nudges(db, tx)
        assert [n.message for n in self._nudges(db)] == ["busy_month: 5"]

    def test_skips_a_naira_threshold_in_another_currency(self, db: Session):
        from app.models.plan import Plan

        _user(db)
        db.get(Plan, TEST_PLAN_ID).currency = "USD"
        db.commit()
        tx = self._debit(db)
        with patch(LOAD_RULES, return_value=[self.RULE]):
            evaluate_transaction_nudges(db, tx)
        assert self._nudges(db) == []

    def test_nudges_switched_off(self, db: Session):
        _user(db, enabled=False)
        tx = self._debit(db)
        with patch(LOAD_RULES, return_value=[self.RULE]):
            evaluate_transaction_nudges(db, tx)
        assert self._nudges(db) == []

    def test_one_nudge_per_transaction_the_most_urgent(self, db: Session, _mock_redis):
        _user(db, language="formal")
        tx = self._debit(db)
        calm = {
            **self.RULE,
            "id": "00000000-0000-0000-0000-000000000002",
            "slug": "calm",
            "gid": "streaks",
            "priority": 20,
            "action": {"tmpls": {"formal": ["Calm."]}, "screen": "budget"},
        }
        urgent = {**self.RULE, "priority": 80}
        with patch(LOAD_RULES, return_value=[calm, urgent]):
            evaluate_transaction_nudges(db, tx)
        [nudge] = self._nudges(db)
        assert nudge.message == "₦60,000.00 went out."
        suppressed = {c.args[0] for c in _mock_redis.pipeline.return_value.incr.call_args_list}
        assert any(k.startswith("nudge:suppressed:" + calm["id"]) for k in suppressed)

    def _spend(self, db: Session, assigned: int):
        """A debit from a category with ``assigned`` this month."""
        from app.models.transaction import Transaction

        category = make_category(db, make_group(db), name="Food")
        if assigned:
            month = clock.month_of(datetime.now(UTC)).strftime("%Y-%m")
            make_budget_month(db, TEST_PLAN_ID, category, month, assigned=assigned)
        tx_id = make_transaction(
            db, TEST_PLAN_ID, make_account(db), amount=-60_000_000, category_id=category
        )
        return db.get(Transaction, tx_id)

    def _rule(self, db: Session, slug: str, *templates: str, **fields) -> dict:
        """A rule that matches every debit, saved so a nudge can point to it."""
        from app.models.nudge_rule import NudgeRule

        rule = {
            **self.RULE,
            "slug": slug,
            "evts": ["debit_cat"],
            "action": {"tmpls": {"formal": list(templates)}, "screen": "budget"},
            **fields,
        }
        row = NudgeRule(**{**rule, "id": str(uuid.uuid4())})
        db.add(row)
        db.commit()
        return {**rule, "id": str(row.id)}

    @pytest.mark.parametrize("template", ["{cat.spend_pct:.0%} used.", "{cat.rem} left."])
    def test_a_rule_about_the_budget_needs_one(self, db: Session, app_log, template: str):
        """With nothing assigned there is no share used and nothing left: the
        rule has no words for it, and the next one that matches speaks."""
        _user(db, language="formal")
        tx = self._spend(db, assigned=0)
        budget = self._rule(db, "budget", template, priority=80)
        plain = self._rule(db, "plain", "{tx.amt} went out.", priority=20)
        with patch(LOAD_RULES, return_value=[budget, plain]):
            evaluate_transaction_nudges(db, tx)
        assert [n.message for n in self._nudges(db)] == ["₦60,000.00 went out."]
        assert not [r for r in app_log.records if r.levelno >= logging.WARNING]

    def test_a_title_about_the_budget_needs_one(self, db: Session):
        _user(db, language="formal")
        tx = self._spend(db, assigned=0)
        rule = self._rule(db, "budget", "{tx.amt} went out.", title="{cat.rem} left")
        with patch(LOAD_RULES, return_value=[rule]):
            evaluate_transaction_nudges(db, tx)
        assert self._nudges(db) == []

    def test_a_rule_can_have_words_for_no_budget(self, db: Session):
        _user(db, language="formal")
        tx = self._spend(db, assigned=0)
        rule = self._rule(db, "budget", "{cat.rem} left.", "Nothing assigned to {cat.name} yet.")
        with patch(LOAD_RULES, return_value=[rule]):
            evaluate_transaction_nudges(db, tx)
        assert [n.message for n in self._nudges(db)] == ["Nothing assigned to Food yet."]

    def test_a_rule_about_the_budget_speaks_when_there_is_one(self, db: Session):
        _user(db, language="formal")
        tx = self._spend(db, assigned=100_000_000)
        rule = self._rule(db, "budget", "{cat.spend_pct:.0%} used, {cat.rem} left.")
        with patch(LOAD_RULES, return_value=[rule]):
            evaluate_transaction_nudges(db, tx)
        assert [n.message for n in self._nudges(db)] == ["60% used, ₦40,000.00 left."]

    @pytest.mark.parametrize(
        "template", ["{cat.colour} left.", "{budget} left.", "{cat.name:.0%}", "{cat.rem left."]
    )
    def test_a_bad_template_costs_one_line_in_the_log(self, db: Session, app_log, template: str):
        _user(db, language="formal")
        tx = self._spend(db, assigned=100_000_000)
        bad = self._rule(db, "bad_rule", template, priority=80)
        plain = self._rule(db, "plain", "{tx.amt} went out.", priority=20)
        with patch(LOAD_RULES, return_value=[bad, plain]):
            evaluate_transaction_nudges(db, tx)
        assert [n.message for n in self._nudges(db)] == ["₦60,000.00 went out."]
        [line] = [r for r in app_log.records if r.levelno >= logging.WARNING]
        assert "bad_rule" in line.getMessage()
        assert line.exc_info is None
