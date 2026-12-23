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

"""OPay's Descriptions, as a row shows them.

Alerts carry the other party's name, sometimes behind ``POS Transfer-``;
statements and receipts add ``Transfer to/from`` and ``| bank | account``
segments. A row shows the other party, or the bill and its number.
"""

from __future__ import annotations

import re

from app.services.ingestion.describe import name_case, register_cleaner, tidy_spaces

_DIRECTION = re.compile(r"^Transfer (?:to|from)\s+", re.IGNORECASE)
_POS = re.compile(r"^POS Transfer\s*-\s*", re.IGNORECASE)
_BILLS = {"airtime": "Airtime", "mobile data": "Mobile data", "electricity": "Electricity"}
_NUMBER = re.compile(r"\d[\d*]{5,}")
# A bank's name OPay sometimes runs onto the end of the party's name.
_BANK_TAIL = re.compile(
    r"\s+(?:OPay|PalmPay|MONIE POINT|Moniepoint|Kuda|(?:First )?Bank Of Nigeria|Access Bank"
    r"|Guaranty Trust Bank|Zenith Bank|United Bank Africa|Wema Bank(?: PLC)?)\s*$",
    re.IGNORECASE,
)
# Money in from another bank: "... | TRFPay backFRM Transfer from ADA OBI TO KEMI".
_FROM = re.compile(r"Transfer from\s+(.+?)(?:\s+TO\s|\s+Transfer\s|\s*\||$)")
_FRM = re.compile(r"FRM\s+(.+?)(?:\s+TO\s|\s*\||$)")
_NOTE = re.compile(r"TRF(.+?)FRM")


def _is_bank(text: str) -> bool:
    return bool(_BANK_TAIL.fullmatch(" " + text)) or "bank" in text.lower()


def _once(name: str) -> str:
    """Each word once: the bank repeats the sender's name inside the text."""
    seen: list[str] = []
    for word in name.split():
        if word.upper() not in (w.upper() for w in seen):
            seen.append(word)
    return " ".join(seen)


def clean(narration: str) -> str:
    segments = [s.strip() for s in narration.split("|")]
    first = segments[0]

    bill = _BILLS.get(first.lower())
    if bill is not None:
        number = next((s for s in segments[1:] if _NUMBER.fullmatch(s)), None)
        return f"{bill} · {number}" if number else bill

    # "Access Bank | 147****532 | TRFFRM ADA Transfer from ADA OBI TO KEMI": the
    # sender is in the text after the account.
    if len(segments) > 2 and _NUMBER.search(segments[1]) and _is_bank(first):
        text = " | ".join(segments[2:])
        found = _FROM.search(text) or _FRM.search(text)
        if found:
            name = name_case(_once(tidy_spaces(found.group(1))))
            note = _NOTE.search(text)
            return f"{name} · {note.group(1).strip()}" if note and note.group(1).strip() else name

    party = _POS.sub("", _DIRECTION.sub("", first))
    # "PAYSTACK" alone, or "8037272698 | Personal Transfer".
    if _NUMBER.fullmatch(party) and len(segments) > 1 and segments[-1]:
        return f"{party} · {segments[-1]}"
    # "BLESSING'S KITCHEN - BLESSING'S KITCHEN" says it once.
    halves = [h.strip() for h in party.split(" - ")]
    if len(halves) == 2 and halves[0].lower() == halves[1].lower():
        party = halves[0]
    return name_case(tidy_spaces(_BANK_TAIL.sub("", party)))


register_cleaner("opay", clean)
