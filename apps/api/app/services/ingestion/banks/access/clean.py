# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Access Bank's Descriptions, as a row shows them.

Alerts name the channel, the other bank and the sender's note before the other
party (``MOBILE TRF TO GTB/for rent/ADA OBI``). Statements have ``Transfer
from``, card payments with the shop's city and country (``WEB PYMT``), and
transfers from another bank's app (``WHO GOT IT/note|WHO SENT IT``).
"""

from __future__ import annotations

import re

from app.services.ingestion.describe import name_case, register_cleaner, tidy_spaces

_FIXED: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"\bStamp Duty\b", re.IGNORECASE), "Stamp duty"),
    (re.compile(r"\bSMS Alert (?:Fee|Charge)", re.IGNORECASE), "SMS alert fee"),
]
_TRANSFER = re.compile(
    r"^(?:\w+ )?TRF (?:TO|FROM|FRM) [^/]*/(?P<note>[^/]*)/(?P<who>.+)$", re.IGNORECASE
)
_FROM = re.compile(r"^Transfer (?:from|to) (?P<who>.+)$", re.IGNORECASE)
# The city is cut to 13 letters.
_CARD = re.compile(
    r"^(?:WEB|POS) PYMT (?P<who>.+?)"
    r"(?: (?:LAGOS|ABUJA|IKEJA|LEKKI|VICTORIA ISLA(?:ND)?|PORT HARCOURT?))?(?: NG)?$",
    re.IGNORECASE,
)
_INWARD = re.compile(r"^[^/|]+/(?P<note>[^|]*)\|(?P<who>.+)$")


def _with_note(who: str, note: str) -> str:
    name, note = name_case(tidy_spaces(who)), tidy_spaces(note)
    return f"{name} · {name_case(note)}" if note and note.upper() != "NONE" else name


def clean(narration: str) -> str:
    text = tidy_spaces(narration)
    for pattern, shown in _FIXED:
        if pattern.search(text):
            return shown
    if m := _TRANSFER.match(text) or _INWARD.match(text):
        return _with_note(m.group("who"), m.group("note"))
    if m := _FROM.match(text) or _CARD.match(text):
        return name_case(tidy_spaces(m.group("who")))
    return name_case(text)


register_cleaner("access", clean)
