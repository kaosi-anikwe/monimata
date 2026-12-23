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

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field

AccountType = Literal["savings", "current", "cash"]


class AccountCreate(BaseModel):
    """A new account.

    - A supported bank: ``bank_slug`` and its 10-digit ``account_number``,
      so its forwarded alerts find it.
    - A bank MoniMata can't read yet: ``institution`` only; the user updates
      it themselves.
    - Cash: neither, with ``account_type`` "cash".
    """

    name: str = Field(min_length=1, max_length=60)
    account_type: AccountType
    currency: str = Field(min_length=3, max_length=3)
    # Minor units; becomes the account's starting balance (Ready to Assign).
    balance: int = 0
    bank_slug: str | None = None
    institution: str | None = Field(default=None, max_length=60)
    # Start from the alerts held for this account: its Start Date and
    # starting balance come from the earliest held alert that states a
    # balance, and ``balance`` is used only when none does.
    from_alerts: bool = False
    account_number: str | None = Field(default=None, pattern=r"^\d{10}$")
    note: str | None = Field(default=None, max_length=200)


class AccountUpdate(BaseModel):
    """Edit account: only the fields sent change."""

    name: str | None = Field(default=None, min_length=1, max_length=60)
    account_type: AccountType | None = None
    note: str | None = Field(default=None, max_length=200)
    exclude_from_net_worth: bool | None = None


class ReconcileRequest(BaseModel):
    """The balance the user's bank shows right now."""

    balance: int = Field(description="Minor units")


class ReconcileResponse(BaseModel):
    # Minor units recorded as an adjustment; 0 when the balance matched.
    delta: int
    transaction_id: str | None = None


class CloseRequest(BaseModel):
    """What happens to a balance left in an account being closed.

    ``to_account_id`` moves it there as a Transfer; ``adjust`` records it as
    an adjustment that leaves Ready to Assign. Neither is needed at zero.
    """

    to_account_id: str | None = None
    adjust: bool = False


class SupportedBankResponse(BaseModel):
    slug: str
    name: str
    channels: list[Literal["email", "statement", "receipt"]]
    # None when we have no logo for the bank; the app shows a lettered tile.
    logo_url: str | None = None


class AlertStatusResponse(BaseModel):
    """How an account's forwarded alerts are doing.

    - ``not_set_up``: no alert yet, and Gmail hasn't asked to forward to the user.
    - ``waiting``: Gmail has asked, and no alert for this account has come.
    - ``working``: alerts are arriving; ``last_alert_at`` is the latest.
    - ``quiet``: none for much longer than usual (``quiet_days``).
    """

    state: Literal["not_set_up", "waiting", "working", "quiet"]
    last_alert_at: datetime | None = None
    quiet_days: int | None = None


class AccountResponse(BaseModel):
    id: str
    name: str
    account_type: AccountType
    # The bank's name, or "Cash".
    institution: str
    # Set when MoniMata reads this bank's alerts.
    bank_slug: str | None = None
    logo_url: str | None = None
    # Only the last four digits ever leave the server.
    account_number_last4: str | None = None
    currency: str
    # Every transaction that counts in the Plan, the starting balance among them.
    balance: int
    # The balance the bank last stated, in an alert or as a statement's closing
    # balance, when it was, and how far MoniMata's balance then was from it.
    bank_balance: int | None = None
    bank_balance_at: datetime | None = None
    bank_balance_from: Literal["alert", "statement"] | None = None
    bank_difference: int = 0
    # Whether MoniMata reads this bank's statements, and is reading one now.
    reads_statements: bool = False
    statement_reading: bool = False
    start_date: date
    note: str | None = None
    reconciled_at: datetime | None = None
    closed_at: datetime | None = None
    exclude_from_net_worth: bool = False
    transaction_count: int = 0
    created_at: datetime
    # Only for accounts at a bank whose alerts MoniMata reads.
    alerts: AlertStatusResponse | None = None
