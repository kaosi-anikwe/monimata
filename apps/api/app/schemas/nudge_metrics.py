# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Pydantic schemas for per-user nudge insight endpoints."""

from __future__ import annotations

from datetime import date

from pydantic import BaseModel


class UserNudgeInsightRule(BaseModel):
    slug: str
    count: int
    delivered: int
    suppressed: int
    categories: list[str]


class UserNudgeInsights(BaseModel):
    period_start: date
    period_end: date
    total_nudges: int
    total_suppressed: int
    opened: int
    dismissed: int
    top_rules: list[UserNudgeInsightRule]
