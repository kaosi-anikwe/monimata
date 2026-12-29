# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Tests for budget logic service."""

from __future__ import annotations

from datetime import date
from types import SimpleNamespace

from app.services.budget_engine import CategoryMonth
from app.services.budget_logic import Progress, category_progress, str_to_month_date


class TestMonthHelpers:
    def test_str_to_month_date(self):
        assert str_to_month_date("2026-05") == date(2026, 5, 1)
        assert str_to_month_date("2026-01") == date(2026, 1, 1)
        assert str_to_month_date("2026-12") == date(2026, 12, 1)


class TestCategoryProgress:
    """The parts of a category's month, by the target's behaviour."""

    @staticmethod
    def _target(behavior: str) -> SimpleNamespace:
        return SimpleNamespace(behavior=behavior)

    @staticmethod
    def _month(carried_over: int = 0, assigned: int = 0, activity: int = 0) -> CategoryMonth:
        return CategoryMonth(
            category_id="c",
            month=date(2026, 5, 1),
            carried_over=carried_over,
            assigned=assigned,
            activity=activity,
        )

    def test_without_a_target_the_months_money_splits_into_spent_and_left(self):
        month = self._month(carried_over=5_000, assigned=40_000, activity=-30_000)
        assert category_progress(None, month, None) == Progress(
            spent=30_000, available=15_000, needed=0, overspent=0
        )

    def test_nothing_assigned_is_all_zero(self):
        assert category_progress(None, self._month(), None) == Progress(0, 0, 0, 0)

    def test_set_aside_counts_only_this_months_assigned(self):
        month = self._month(carried_over=40_000, assigned=30_000)
        assert category_progress(self._target("set_aside"), month, 10_000) == Progress(
            spent=0, available=30_000, needed=10_000, overspent=0
        )

    def test_set_aside_spending_beyond_assigned_comes_from_carried_over(self):
        month = self._month(carried_over=40_000, assigned=30_000, activity=-50_000)
        assert category_progress(self._target("set_aside"), month, 0) == Progress(
            spent=30_000, available=0, needed=0, overspent=0
        )

    def test_refill_counts_carried_over_and_assigned(self):
        month = self._month(carried_over=10_000, assigned=20_000, activity=-5_000)
        assert category_progress(self._target("refill"), month, 10_000) == Progress(
            spent=5_000, available=25_000, needed=10_000, overspent=0
        )

    def test_balance_counts_available_with_spending_already_out(self):
        month = self._month(assigned=50_000, activity=-20_000)
        assert category_progress(self._target("balance"), month, 10_000) == Progress(
            spent=0, available=30_000, needed=10_000, overspent=0
        )

    def test_overspent_shows_how_far_below_zero(self):
        # A target of 15,000: 5,000 more covers the 4,000 and leaves 1,000.
        month = self._month(assigned=10_000, activity=-14_000)
        assert category_progress(self._target("refill"), month, 5_000) == Progress(
            spent=10_000, available=0, needed=1_000, overspent=4_000
        )

    def test_a_target_whose_need_is_undefined_draws_like_no_target(self):
        month = self._month(assigned=20_000, activity=-5_000)
        assert category_progress(self._target("set_aside"), month, None) == Progress(
            spent=5_000, available=15_000, needed=0, overspent=0
        )
