# MoniMata - zero-based budgeting for Nigerians
# Copyright (C) 2026  MoniMata Contributors
#
# This program is free software: you can redistribute it and/or modify
# it under the terms of the GNU Affero General Public License as published
# by the Free Software Foundation, either version 3 of the License, or
# (at your option) any later version.
#
# This program is distributed in the hope that it will be useful,
# but WITHOUT ANY WARRANTY; without even the implied warranty of
# MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
# GNU Affero General Public License for more details.
#
# You should have received a copy of the GNU Affero General Public License
# along with this program.  If not, see <https://www.gnu.org/licenses/>.

"""Pydantic schemas for the nudge endpoints."""

from __future__ import annotations

from datetime import datetime
from enum import StrEnum
from typing import Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import BaseModel, Field, computed_field, field_validator


class NudgeTriggerType(StrEnum):
    nudge = "nudge"
    system = "system"
    statement_received = "statement_received"
    statement_processed = "statement_processed"
    receipt_received = "receipt_received"
    receipt_processed = "receipt_processed"
    receipt_failed = "receipt_failed"
    receipt_duplicate = "receipt_duplicate"
    statement_failed = "statement_failed"
    ai_credential_invalid = "ai_credential_invalid"
    alert_held = "alert_held"
    alert_held_closed = "alert_held_closed"
    alerts_quiet = "alerts_quiet"
    plan_invited = "plan_invited"
    plan_joined = "plan_joined"
    plan_left = "plan_left"
    plan_removed = "plan_removed"
    plan_yours = "plan_yours"
    plan_inherited = "plan_inherited"
    plan_owner = "plan_owner"
    plan_lapsed = "plan_lapsed"


class NudgeScreen(StrEnum):
    """Valid navigation targets for nudge press actions."""

    transactions = "transactions"
    transaction = "transaction"
    review = "review"
    budget = "budget"
    target = "target"
    nudges = "nudges"
    accounts = "accounts"
    settings = "settings"
    ai_settings = "ai_settings"
    plans = "plans"
    together = "together"
    invite = "invite"


class NudgeKind(StrEnum):
    """Nudges come from rules about the user's spending; updates are
    MoniMata's operational messages."""

    nudge = "nudge"
    update = "update"


# ── Context models ────────────────────────────────────────────────────────────
# The context JSONB is persisted on the Nudge row AND sent in the push
# notification data payload.  The same shape is available via GET /nudges.


class DSLNudgeContext(BaseModel):
    """Context for DSL-driven behavioural nudges (trigger_type == "nudge")."""

    nudge_type: str = Field(description="Rule slug, e.g. 'high_spend_pct'")
    slug: str = Field(description="Same as nudge_type")
    gid: str = Field(description="Group ID for theming, e.g. 'spend_alerts'")
    evt_type: str = Field(description="Event bucket: debit_cat, credit_uncat, etc.")
    screen: NudgeScreen = Field(description="Navigation target on press")
    transaction_id: str = Field(description="Triggering transaction UUID")
    category_id: str | None = Field(None, description="Budget category UUID")
    category_name: str | None = Field(None, description="Human-readable category name")
    amount: int = Field(description="Transaction amount in milliunits (negative for debits)")
    currency: str = Field("NGN", description="The plan's currency (ISO 4217)")
    match_count: int = Field(0, description="Historical txs matching the rule's count_where")
    spend_pct: float | None = Field(None, description="Budget usage ratio 0.0–1.0+")
    budget_amount: int | None = Field(None, description="Total assigned for the month")
    budget_remaining: int | None = Field(None, description="Budget remaining")


class OperationalNudgeContext(BaseModel):
    """Base context for operational notifications."""

    nudge_type: str = Field(description="Same as trigger_type")
    screen: NudgeScreen = Field(description="Navigation target on press")
    bank_name: str | None = Field(None, description="Display name of the bank")
    # Optional fields present on specific trigger types
    transaction_id: str | None = Field(None, description="Related transaction UUID")
    amount: int | None = Field(None, description="Amount in milliunits (naira: from a bank)")
    currency: str | None = Field(None, description="The amount's currency (ISO 4217)")
    amount_display: str | None = Field(None, description="The amount, formatted")
    direction: str | None = Field(None, description="'credit' or 'debit'")
    imported: int | None = Field(None, description="Number of imported transactions")
    updated: int | None = Field(None, description="Number of updated transactions")
    reason: str | None = Field(
        None, description="Failure reason: 'unrecognised', 'no_account', 'parse_failed'"
    )
    account_id: str | None = Field(None, description="The account it's about, to open it")
    invite_code: str | None = Field(None, description="The invite to a plan, to open it")
    days: int | None = Field(None, description="How many days an account's alerts have been quiet")


# ── Push data model ──────────────────────────────────────────────────────────
# The push data dict includes the full context plus canonical routing fields.


class NudgePushData(BaseModel):
    """Shape of the ``data`` dict inside the push notification payload.

    Includes the full nudge context plus canonical routing fields
    (``trigger_type``, ``nudge_id``, ``nudge_type``, ``screen``).
    The same context is available via ``GET /nudges``.
    """

    trigger_type: str = Field(description="'nudge' for DSL, or operational type")
    nudge_id: str = Field(description="UUID of the persisted Nudge row")
    nudge_type: str = Field(description="Rule slug (DSL) or trigger_type (operational)")
    screen: NudgeScreen = Field(description="Navigation target on press")
    category_id: str | None = Field(None, description="Present when nudge has a category")
    transaction_id: str | None = Field(None, description="Present for transaction-linked nudges")


class NudgeResponse(BaseModel):
    id: str
    trigger_type: NudgeTriggerType
    title: str | None
    message: str
    context: DSLNudgeContext | OperationalNudgeContext | None = None
    plan_id: str | None = Field(None, description="The plan it is about")
    category_id: str | None = None
    is_opened: bool
    is_dismissed: bool
    delivered_at: datetime | None = None
    created_at: datetime

    model_config = {"from_attributes": True}

    @computed_field  # type: ignore[prop-decorator]
    @property
    def kind(self) -> NudgeKind:
        return NudgeKind.nudge if self.trigger_type == "nudge" else NudgeKind.update


class NudgeListResponse(BaseModel):
    nudges: list[NudgeResponse]
    next_cursor: str | None = Field(
        None, description="Pass as `cursor` for the next page; null on the last page"
    )


class UnreadCounts(BaseModel):
    """Nudges and updates not yet opened or dismissed: the bell's dot and the
    counts on the Nudges page's tabs."""

    nudges: int
    updates: int


class NudgeSettingsUpdate(BaseModel):
    enabled: bool | None = Field(None, description="Nudges on or off")
    updates_push: bool | None = Field(None, description="Push updates (they are always listed)")
    transactions_push: bool | None = Field(
        None, description="Push each transaction that arrives by itself"
    )
    quiet_hours_start: str | None = Field(
        None,
        pattern=r"^([01]\d|2[0-3]):[0-5]\d$",
        description="HH:MM on the user's clock, e.g. '23:00'",
    )
    quiet_hours_end: str | None = Field(
        None,
        pattern=r"^([01]\d|2[0-3]):[0-5]\d$",
        description="HH:MM on the user's clock, e.g. '07:00'",
    )
    fatigue_limit: int | None = Field(None, ge=1, le=10)
    language: Literal["pidgin", "formal"] | None = None


class NudgeSettingsResponse(BaseModel):
    enabled: bool
    updates_push: bool
    transactions_push: bool
    quiet_hours_start: str
    quiet_hours_end: str
    fatigue_limit: int
    language: Literal["pidgin", "formal"]


class RegisterDeviceRequest(BaseModel):
    token: str = Field(
        ...,
        min_length=1,
        max_length=512,
        description="Expo push token ('ExponentPushToken[...]')",
    )
    platform: Literal["ios", "android"]
    time_zone: str = Field("Africa/Lagos", max_length=64, description="The phone's IANA time zone")
    hide_amounts: bool = Field(False, description="Leave amounts out of this phone's pushes")

    @field_validator("time_zone")
    @classmethod
    def _known_zone(cls, v: str) -> str:
        try:
            ZoneInfo(v)
        except (ZoneInfoNotFoundError, ValueError) as exc:
            raise ValueError(f"Unknown time zone {v!r}") from exc
        return v
