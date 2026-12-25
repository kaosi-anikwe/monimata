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

from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.schemas.streak import StreakResponse
from app.schemas.transactions import TransactionResponse
from app.services.categorization.kinds import CategoryKind

Ids = Annotated[list[UUID], Field(min_length=1, max_length=2000)]


class ReviewCategory(BaseModel):
    id: UUID
    name: str
    emoji: str | None

    model_config = ConfigDict(from_attributes=True)


class CategoryToAdd(BaseModel):
    """A Category the Plan doesn't have, that this Merchant's Transactions
    belong in. Filing under it adds it."""

    kind: CategoryKind
    name: str
    emoji: str


class ReviewOffer(BaseModel):
    # The Prediction, which counts already.
    category: ReviewCategory | None
    # Others it may be, likeliest first.
    suggestions: list[ReviewCategory]
    add: CategoryToAdd | None


class ReviewGroup(ReviewOffer):
    """Money out to one Merchant, all with the same Prediction or none."""

    name: str
    total: int  # what they add up to, positive
    transactions: list[TransactionResponse]


class ReviewCard(ReviewOffer):
    """One Transaction and what to ask about it."""

    ask: Literal["category", "transfer", "refund", "duplicate"]
    transaction: TransactionResponse
    # transfer: what could be its other half, nearest first…
    halves: list[TransactionResponse]
    # …or the cash account, when it's cash withdrawn.
    to_account_id: UUID | None
    # duplicate: the one that was here first.
    duplicate_of: TransactionResponse | None


class ReviewResponse(BaseModel):
    # Everything that waits, also when there are more than ``cards`` holds.
    count: int
    # Groups of bank alerts waiting for the user to say which account they're for.
    held: int
    groups: list[ReviewGroup]
    cards: list[ReviewCard]


class ReviewCount(BaseModel):
    count: int


class ReviewConfirm(BaseModel):
    transaction_ids: Ids


class ReviewCategorise(BaseModel):
    """Where they belong: a Category, one to add, or neither for Income."""

    transaction_ids: Ids
    category_id: UUID | None = None
    add: CategoryKind | None = None

    @model_validator(mode="after")
    def one_or_neither(self) -> ReviewCategorise:
        if self.category_id is not None and self.add is not None:
            raise ValueError("Send a category or one to add, not both")
        return self


class PushConfirm(BaseModel):
    """What an iPhone sends back when Confirm is pressed on a push."""

    confirm_pass: str = Field(max_length=2000)


class ReviewTransfer(BaseModel):
    """Which Transaction is the other half, or the account where MoniMata
    records it."""

    transaction_id: UUID
    match_id: UUID | None = None
    account_id: UUID | None = None

    @model_validator(mode="after")
    def exactly_one(self) -> ReviewTransfer:
        if (self.match_id is None) == (self.account_id is None):
            raise ValueError("Send the other half or its account")
        return self


class ReviewOne(BaseModel):
    transaction_id: UUID


class ReviewDuplicate(ReviewOne):
    same: bool


class ReviewDone(BaseModel):
    """What an answer did. ``undo_id`` is None when it changed nothing."""

    undo_id: UUID | None
    changed: int
    category: ReviewCategory | None
    streak: StreakResponse | None = Field(
        None, description="Set when this is what made today count for the user's Streak"
    )
