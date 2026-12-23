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

"""How a Description is shown.

Each bank writes its Descriptions in its own way, so each bank cleans its
own: ``banks/<slug>/clean.py`` turns the bank's text into what a row shows,
and registers it here. The bank's text itself is never changed. A bank
without a cleaner shows its text as written.
"""

from __future__ import annotations

import re
from collections.abc import Callable

Cleaner = Callable[[str], str]

_CLEANERS: dict[str, Cleaner] = {}

# Short words that stay in capitals when a name is title-cased.
_ACRONYMS = frozenset(
    {"ATM", "POS", "UBA", "GTB", "VAT", "SMS", "NMC", "FBN", "MTN", "NTA", "LTD", "PLC", "II"}
)


def register_cleaner(slug: str, cleaner: Cleaner) -> None:
    _CLEANERS[slug] = cleaner


def display_description(bank_slug: str | None, narration: str) -> str:
    """What a row shows for a transaction's Description."""
    cleaner = _CLEANERS.get(bank_slug or "")
    if cleaner is None:
        return narration
    try:
        shown = cleaner(narration).strip()
    except Exception:  # a cleaner never breaks a list
        return narration
    return shown or narration


def name_case(text: str) -> str:
    """Title-case text the bank wrote in capitals ("VITUS UGWU" → "Vitus Ugwu").

    Text already in mixed case is left alone, and known acronyms keep their
    capitals.
    """
    letters = [c for c in text if c.isalpha()]
    if not letters or sum(c.isupper() for c in letters) < 0.7 * len(letters):
        return text

    def word(match: re.Match[str]) -> str:
        w = match.group(0)
        return w if w in _ACRONYMS else w.capitalize()

    return re.sub(r"[A-Za-z][A-Za-z']*", word, text)


def tidy_spaces(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip(" -/|")
