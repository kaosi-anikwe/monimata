# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Money in milliunits: one scale for every currency, shown and rounded
by the currency's own decimals."""

from __future__ import annotations

from datetime import UTC, date, datetime
from types import SimpleNamespace

import pytest

from app.core.currencies import DECIMALS, is_supported
from app.core.money import format_money, from_kobo, hide_amounts, round_up, step
from app.services.budget_logic import required_this_month
from app.services.dsl_engine import Money, hydrate_context
from app.services.ingestion.base import ParsedTransaction


class TestCurrencies:
    def test_every_kind_of_currency_is_offered(self):
        assert DECIMALS["NGN"] == 2
        assert DECIMALS["JPY"] == 0
        assert DECIMALS["XOF"] == 0
        assert DECIMALS["KWD"] == 3

    def test_funds_metals_and_test_codes_are_not(self):
        for code in ("XAU", "XDR", "XTS", "XXX", "CLF", "USN", "ABC"):
            assert not is_supported(code), code


class TestMoney:
    @pytest.mark.parametrize(
        ("amount", "currency", "shown"),
        [
            (1_234_560, "NGN", "₦1,234.56"),
            (-1_234_560, "NGN", "₦1,234.56"),
            (500_000, "JPY", "¥500"),
            (1_250, "KWD", "KWD 1.250"),
            (99_990, "USD", "$99.99"),
            (5_000_000, "XOF", "CFA5,000"),
        ],
    )
    def test_format(self, amount: int, currency: str, shown: str):
        assert format_money(amount, currency) == shown

    def test_the_smallest_coin(self):
        assert step("NGN") == 10
        assert step("JPY") == 1000
        assert step("KWD") == 1

    def test_round_up_to_a_whole_coin(self):
        assert round_up(33_333_334, "NGN") == 33_333_340
        assert round_up(33_333_334, "JPY") == 33_334_000
        assert round_up(33_333_334, "KWD") == 33_333_334
        assert round_up(33_333_340, "NGN") == 33_333_340

    def test_bank_alerts_are_parsed_in_kobo_and_read_in_milliunits(self):
        assert from_kobo(123_456) == 1_234_560
        parsed = ParsedTransaction(
            transaction_type="debit",
            amount_kobo=500_000,
            account_last4="1234",
            balance_kobo=2_000_050,
            narration="POS",
            sender_email=None,
        )
        assert parsed.amount == 5_000_000
        assert parsed.balance == 20_000_500
        parsed.balance_kobo = None
        assert parsed.balance is None


class TestTargetsRound:
    def _target(self, amount: int) -> SimpleNamespace:
        return SimpleNamespace(
            frequency="yearly",
            behavior="set_aside",
            target_amount=amount,
            target_date=date(2027, 3, 31),
            day_of_week=None,
        )

    def test_a_share_rounds_up_to_the_currencys_coin(self):
        today = date(2027, 1, 15)  # three months to go
        # ₦100,000 over 3 months: ₦33,333.34 a month, not 33,333.333…
        assert required_this_month(self._target(100_000_000), None, today, "NGN") == 33_333_340
        # ¥100,000 over 3 months: ¥33,334.
        assert required_this_month(self._target(100_000_000), None, today, "JPY") == 33_334_000


class TestWeeklyTargets:
    def test_one_without_a_day_asks_for_the_months_sundays_whatever_today_is(self):
        target = SimpleNamespace(
            frequency="weekly",
            behavior="set_aside",
            target_amount=5_000_000,
            target_date=None,
            day_of_week=None,
        )
        # December 2026 has four Sundays and Mondays, and five Tuesdays.
        for day in range(1, 32):
            assert required_this_month(target, None, date(2026, 12, day), "NGN") == 20_000_000
        target.day_of_week = 1
        assert required_this_month(target, None, date(2026, 12, 6), "NGN") == 25_000_000


class TestNudgeText:
    def test_amounts_render_in_the_plans_currency(self):
        assert f"{Money(32_000_000, 'NGN')}" == "₦32,000.00"
        assert f"{Money(32_000_000, 'GHS')}" == "GH₵32,000.00"
        assert f"{Money(-5_000, 'NGN'):,}" == "-5,000"
        assert Money(-5_000, "NGN") < 0

    def test_context_carries_the_currency(self):
        tx = SimpleNamespace(
            id="tx",
            amount=-35_000_000,
            type="debit",
            category_id=None,
            date=datetime(2027, 1, 15, 12, tzinfo=UTC),
        )
        ctx = hydrate_context(tx, None, None, [], currency="USD")  # type: ignore[arg-type]
        assert str(ctx["tx"].amt) == "$35,000.00"


@pytest.mark.parametrize(
    ("text", "hidden"),
    [
        ("₦45,000.00 of ₦50,000.00 (90%).", "₦•••••• of ₦•••••• (90%)."),
        ("CA$12.50, then KSh1,000.00", "CA$••••••, then KSh••••••"),
        ("KWD 1.250 and ¥500", "KWD •••••• and ¥••••••"),
        # Numbers that aren't money stay.
        ("3 to review at R2D2 on 12 May", "3 to review at R2D2 on 12 May"),
    ],
)
def test_hiding_amounts(text: str, hidden: str):
    assert hide_amounts(text) == hidden


def test_the_app_offers_the_same_currencies():
    """The app's picker (apps/mobile/src/lib/money/currencies.ts) and this
    list must agree, decimals included."""
    import re
    from pathlib import Path

    source = Path(__file__).parents[2] / "mobile/src/lib/money/currencies.ts"
    if not source.exists():
        pytest.skip("the mobile app isn't checked out beside the API")
    rows = re.findall(r'\["([A-Z]{3})", "[^"]+", ([023])', source.read_text())
    assert {code: int(d) for code, d in rows} == DECIMALS
