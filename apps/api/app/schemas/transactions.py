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

from __future__ import annotations

import datetime as dt
from datetime import datetime
from enum import StrEnum
from typing import Literal
from uuid import UUID

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, field_validator

from app.models.transaction import TransactionSource


class TransactionTypeFilter(StrEnum):
    debit = "debit"
    credit = "credit"
    all = "all"


class TransactionSplitResponse(BaseModel):
    id: UUID
    category_id: UUID | None
    amount: int  # minor units
    memo: str | None

    model_config = ConfigDict(from_attributes=True)


class TransactionResponse(BaseModel):
    id: UUID
    account_id: UUID
    date: datetime
    amount: int  # minor units — negative = debit, positive = credit
    narration: str
    # The Description as a row shows it.
    display_name: str = ""
    type: str  # "debit" | "credit"
    balance_after: int | None
    category_id: UUID | None
    memo: str | None
    is_split: bool
    source: TransactionSource
    # A statement lists it, so its amount, date, direction and account are settled.
    locked: bool = False
    # Whether it counts in the Plan; False for history from before its account started.
    counts: bool = True
    # The transaction it may repeat, for Review to ask about.
    possible_duplicate_of: UUID | None = None
    created_by: UUID | None = None  # the member it came from; None when MoniMata made it
    recurrence_id: UUID | None
    # Shared by a Transfer's two halves; None otherwise.
    transfer_id: UUID | None = None
    # A Transfer's half MoniMata wrote down before the bank reported it.
    recorded_half: bool = False
    # Added from a repeat, before the bank reported it.
    from_repeat: bool = False
    splits: list[TransactionSplitResponse]
    created_at: datetime
    updated_at: datetime
    # Categorisation telemetry — used by clients to surface manual-review prompts
    # for low-confidence assignments.
    categorization_source: (
        Literal["exact_match", "global_merchant", "keyword", "vector", "heuristic", "llm", "manual"]
        | None
    )
    category_confidence: int  # 0–100; 0 = unresolved / LLM failure

    model_config = ConfigDict(from_attributes=True)


class OtherHalf(BaseModel):
    """The other half of a Transfer."""

    id: UUID
    account_id: UUID
    recorded_half: bool

    model_config = ConfigDict(from_attributes=True)


RepeatFrequency = Literal["daily", "weekly", "biweekly", "monthly", "yearly"]


class RepeatRequest(BaseModel):
    frequency: RepeatFrequency
    # The last day one can be due. None: until it's stopped.
    ends_on: dt.date | None = None


class RepeatResponse(BaseModel):
    frequency: RepeatFrequency
    next_due: dt.date
    ends_on: dt.date | None
    # Nothing else in the repeat is left to copy, so deleting this one ends it.
    only_one: bool = False

    model_config = ConfigDict(from_attributes=True)


class TransactionDetailResponse(TransactionResponse):
    other_half: OtherHalf | None = None
    # How it repeats, when it does.
    repeat: RepeatResponse | None = None


class TransactionListResponse(BaseModel):
    items: list[TransactionResponse]
    total: int
    page: int
    limit: int

    model_config = ConfigDict(from_attributes=True)


class TransactionSplitItem(BaseModel):
    category_id: UUID
    amount: int  # minor units; must be > 0
    memo: str | None = None

    @field_validator("amount")
    @classmethod
    def amount_positive(cls, v: int) -> int:
        if v <= 0:
            raise ValueError("Split amount must be positive")
        return v


class TransactionPatchRequest(BaseModel):
    """
    Patch a transaction: only what's sent changes. One a statement lists keeps
    its amount, date, direction and account.
    """

    category_id: UUID | None = None
    memo: str | None = None
    type: Literal["debit", "credit"] | None = None
    amount: int | None = None  # minor units, positive — sign derived from type
    narration: str | None = None
    date: AwareDatetime | None = None
    account_id: UUID | None = None
    # In place of a category: the lines a split one now has.
    splits: list[TransactionSplitItem] | None = Field(None, min_length=2)


class TransactionSplitRequest(BaseModel):
    splits: list[TransactionSplitItem]

    @field_validator("splits")
    @classmethod
    def at_least_two_splits(cls, v: list[TransactionSplitItem]) -> list[TransactionSplitItem]:
        if len(v) < 2:
            raise ValueError("A split requires at least 2 items")
        return v


class ManualTransactionRequest(BaseModel):
    # Made by the app, so one it sends twice is only added once.
    id: UUID | None = None
    # Copies the user has changed since the app sent them, not knowing if they
    # arrived. Any that did is taken back.
    replaces: list[UUID] = Field(default_factory=list, max_length=20)
    account_id: UUID
    date: AwareDatetime
    amount: int  # milliunits (ADR 0006); negative = debit, positive = credit
    narration: str = ""
    type: Literal["debit", "credit"]
    category_id: UUID | None = None
    memo: str | None = None
    # In place of a category: money out filed under several.
    splits: list[TransactionSplitItem] | None = Field(None, min_length=2)
    repeat: RepeatRequest | None = None

    @field_validator("amount")
    @classmethod
    def amount_nonzero(cls, v: int) -> int:
        if v == 0:
            raise ValueError("Amount cannot be zero")
        return v


# ── Phase 6 — clustering & review queue ──────────────────────────────────────


class TransferCreateRequest(BaseModel):
    # Made by the app, so one it sends twice is only added once. It becomes the
    # Transfer's ``transfer_id``.
    id: UUID | None = None
    replaces: list[UUID] = Field(default_factory=list, max_length=20)
    from_account_id: UUID
    to_account_id: UUID | None = None  # None: withdrawn to cash
    amount: int = Field(gt=0)  # milliunits
    date: AwareDatetime
    memo: str | None = None
    repeat: RepeatRequest | None = None


class TransferMarkRequest(BaseModel):
    account_id: UUID | None = None  # None: the cash account
    # Which transaction there is the other half, when several could be.
    match_id: UUID | None = None
    # None of them: record the other half.
    record: bool = False


class ClusterItem(BaseModel):
    key: str  # representative cleaned_narration (most frequent member)
    member_narrations: list[str]  # all narrations merged into this cluster
    count: int  # total transaction count across all members
    total_amount: int  # sum of ABS(amount) in minor units


class ClustersResponse(BaseModel):
    clusters: list[ClusterItem]
    total_uncategorised: int  # total uncategorised transaction count for progress display


class ClusterCategorizeRequest(BaseModel):
    cluster_key: str
    category_id: UUID


class ClusterCategorizeResponse(BaseModel):
    updated_count: int


class CategorySuggestion(BaseModel):
    category_id: UUID
    category_name: str
    confidence: int  # 0-100
    source: str  # "exact_match" | "global_merchant" | "keyword" | "heuristic"


class ReviewQueueItem(BaseModel):
    transaction: TransactionResponse
    suggestions: list[CategorySuggestion]
    remaining_count: int  # uncategorised transactions still in the queue


class ConfirmCategoryRequest(BaseModel):
    category_id: UUID | None = None  # required for debits; optional for credits
