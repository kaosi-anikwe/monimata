"""Tests for budget logic service."""

from __future__ import annotations

from datetime import date
from types import SimpleNamespace

from app.services.budget_engine import CategoryMonth
from app.services.budget_logic import str_to_month_date, target_progress


class TestMonthHelpers:
    def test_str_to_month_date(self):
        assert str_to_month_date("2026-05") == date(2026, 5, 1)
        assert str_to_month_date("2026-01") == date(2026, 1, 1)
        assert str_to_month_date("2026-12") == date(2026, 12, 1)


class TestTargetProgress:
    """How far this month's funding has got, by the target's behaviour."""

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

    def test_no_target_has_no_progress(self):
        assert target_progress(None, self._month(), None) is None

    def test_nothing_left_to_assign_is_complete(self):
        assert target_progress(self._target("set_aside"), self._month(), 0) == 1.0

    def test_set_aside_counts_assigned(self):
        month = self._month(carried_over=40_000, assigned=30_000)
        assert target_progress(self._target("set_aside"), month, 10_000) == 0.75

    def test_refill_counts_carried_over_and_assigned(self):
        month = self._month(carried_over=10_000, assigned=20_000)
        assert target_progress(self._target("refill"), month, 10_000) == 0.75

    def test_balance_counts_available(self):
        month = self._month(assigned=50_000, activity=-20_000)
        assert target_progress(self._target("balance"), month, 10_000) == 0.75

    def test_overspent_counts_as_nothing_funded(self):
        month = self._month(assigned=0, activity=-5_000)
        assert target_progress(self._target("balance"), month, 10_000) == 0.0
