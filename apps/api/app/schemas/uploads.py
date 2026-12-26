# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel


class ReceiptDraft(BaseModel):
    """What a receipt says, to fill in the add or edit form with."""

    account_id: str
    # The other side, when that's one of the plan's accounts too: a Transfer.
    to_account_id: str | None = None
    type: Literal["debit", "credit"]
    amount: int  # milliunits, positive
    # Null when the receipt's date couldn't be read.
    date: datetime | None = None
    narration: str
    # Sent back with the transaction, so the bank's own report of it isn't added
    # a second time.
    reference: str | None = None


class ReceiptReadResponse(BaseModel):
    """One of the two: the transaction that was already there, or a draft."""

    transaction_id: str | None = None
    draft: ReceiptDraft | None = None


class StatementAccepted(BaseModel):
    """The statement is being read into this account."""

    account_id: str


class UploadPassResponse(BaseModel):
    """Sent back with each file shared from another app, until ``until``."""

    upload_pass: str
    until: datetime
