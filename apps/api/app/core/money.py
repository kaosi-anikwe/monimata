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

"""
Money: every amount the API stores or returns is an integer count of
milliunits, thousandths of the plan's currency. ₦1,234.56 is 1_234_560;
¥500 is 500_000; KWD 1.250 is 1_250.

The currency's own decimals (app/core/currencies.py) decide how an amount is
shown and how a calculation rounds: a share of a naira target rounds up to
the kobo, a share of a yen target to the yen.
"""

from __future__ import annotations

import re

from app.core.currencies import DECIMALS, SYMBOLS

MILLIUNITS = 1000

# An amount as ``format_money`` writes it, longest symbol first: CA$ before $.
_AMOUNT = re.compile(
    "(?<![A-Za-z])("
    + "|".join(map(re.escape, sorted(SYMBOLS.values(), key=len, reverse=True)))
    + "|"
    + "|".join(f"{code} " for code in sorted(DECIMALS))
    + r")\d+(?:,\d{3})*(?:\.\d+)?(?![A-Za-z0-9])"
)


def from_kobo(kobo: int) -> int:
    """Naira amounts from bank alerts, which are parsed in kobo."""
    return kobo * 10


def step(currency: str) -> int:
    """Milliunits in the currency's smallest coin: 10 for naira (a kobo),
    1000 for yen, 1 for dinar (a fils)."""
    return 10 ** (3 - DECIMALS.get(currency, 2))


def round_up(amount: int, currency: str) -> int:
    """Up to the next whole coin."""
    s = step(currency)
    return -(-amount // s) * s


def format_money(amount: int, currency: str) -> str:
    """₦1,234.56 for 1_234_560 in NGN. Shows the magnitude: callers say
    whether it's money in or out."""
    decimals = DECIMALS.get(currency, 2)
    number = f"{abs(amount) / MILLIUNITS:,.{decimals}f}"
    symbol = SYMBOLS.get(currency)
    return f"{symbol}{number}" if symbol else f"{currency} {number}"


def hide_amounts(text: str) -> str:
    """``text`` with every amount in it blanked, as the app shows a hidden one."""
    return _AMOUNT.sub(r"\1••••••", text)
