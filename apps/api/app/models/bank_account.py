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

import uuid
from datetime import UTC, date, datetime
from typing import TYPE_CHECKING, Any

from sqlalchemy import BigInteger, Boolean, DateTime, ForeignKey, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core import clock
from app.core.database import Base

if TYPE_CHECKING:
    from app.models.transaction import Transaction


class BankAccount(Base):
    __tablename__ = "bank_accounts"

    id: Mapped[str] = mapped_column(
        UUID(as_uuid=False), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    plan_id: Mapped[str] = mapped_column(
        UUID(as_uuid=False),
        ForeignKey("plans.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    # The member whose account it is: it closes when they leave the plan, and
    # their bank alerts look for it first.
    added_by: Mapped[str | None] = mapped_column(
        UUID(as_uuid=False), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    institution: Mapped[str] = mapped_column(Text, nullable=False)
    # Machine-readable registry slug, e.g. "opay", "gtbank".  Set from the
    # supported-banks list when the account is created; used for exact-match
    # filtering instead of case-insensitive institution name searches.
    bank_slug: Mapped[str | None] = mapped_column(String(50), nullable=True, index=True)
    account_name: Mapped[str] = mapped_column(Text, nullable=False)
    # User-defined display name — always editable, overrides account_name in the UI
    alias: Mapped[str | None] = mapped_column(Text, nullable=True)
    # Full 10-digit NUBAN, stored AES-256-GCM encrypted
    account_number: Mapped[str | None] = mapped_column(Text, nullable=True)
    account_type: Mapped[str] = mapped_column(
        String(20), nullable=False
    )  # SAVINGS | CURRENT | CASH
    currency: Mapped[str] = mapped_column(String(10), nullable=False, default="NGN")
    balance: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)  # minor units
    # Timestamp of the last manual balance update
    balance_as_of: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # Append-only JSONB audit log: [{amount, note, changed_at}, …]
    balance_adjustments: Mapped[list[dict[str, Any]] | None] = mapped_column(JSONB, nullable=True)
    # Timestamp of the last bank alert processed for this account
    last_synced_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    exclude_from_net_worth: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    # The account's own words about itself ("Salary comes in here on the 25th").
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    # The moment the starting balance was true: the account counts in the Plan
    # from here (ADR 0008). What happened earlier the same day is already in
    # that balance.
    starts_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=clock.now
    )
    # When it first started, once a fresh start has moved ``starts_at``. Null
    # until then.
    first_starts_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # The closing balance on the latest statement, and the moment it was true.
    statement_balance: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    statement_balance_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    # Set while a statement is being read.
    statement_reading_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    # When the user last confirmed the balance against their bank.
    reconciled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # NULL = open. A closed account keeps its transactions in the Plan and in
    # Reports, and can be reopened.
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # When the user was last told this account's alerts had gone quiet, so
    # each quiet spell is told once.
    quiet_told_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(UTC),
    )

    @property
    def start_date(self) -> date:
        """The Start Date: the day the account starts counting."""
        return clock.local_date(self.starts_at)

    # relationships
    transactions: Mapped[list["Transaction"]] = relationship(
        back_populates="account", cascade="all, delete-orphan"
    )
