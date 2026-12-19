"""Tests for budget logic service."""

from __future__ import annotations

from datetime import date

from app.services.budget_logic import str_to_month_date


class TestMonthHelpers:
    def test_str_to_month_date(self):
        assert str_to_month_date("2026-05") == date(2026, 5, 1)
        assert str_to_month_date("2026-01") == date(2026, 1, 1)
        assert str_to_month_date("2026-12") == date(2026, 12, 1)
