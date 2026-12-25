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

"""FirstBank's Descriptions, as a row shows them.

FirstBank prefixes the channel (``PA:UP…/``, ``CPWInward:…/``, ``FIP:MB:PCM/``,
``FBNMOBILE:``, ``POS TRAN-``) and statements add a serial (``S47796614``) and
a reference (``Ref000652798837``). A row shows the other party, with the
sender's note when there is one, or the charge in plain words.
"""

from __future__ import annotations

import re

from app.services.ingestion.describe import name_case, register_cleaner, tidy_spaces

_SERIAL = re.compile(r"^S\d+\s+")
_REF = re.compile(r"\s+Ref\S*(?:\s+TRANSACTION\(S\))?(?:\s+Closing Balance)?\s*$")

# Charges and interest, by what the text contains.
_FIXED: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"^\d{10}:Int\.Pd:"), "Interest"),
    (re.compile(r"SMS Alert Charge VAT", re.IGNORECASE), "SMS alert charge VAT"),
    (re.compile(r"SMS Alert Charge", re.IGNORECASE), "SMS alert charge"),
    (re.compile(r"VAT On Mntce Fee", re.IGNORECASE), "Card maintenance VAT"),
    (re.compile(r"Card Mntce", re.IGNORECASE), "Card maintenance"),
    (re.compile(r"^Stamp Duty", re.IGNORECASE), "Stamp duty"),
    (re.compile(r"^Electronic Money Transfer Levy", re.IGNORECASE), "Transfer levy"),
    (re.compile(r"^FIP CHARGES$", re.IGNORECASE), "Transfer charge"),
]

_POS = re.compile(r"^POS TRAN-(?:T )?(?P<who>[^/]+?)(?:\s+\d{3})?/")
_ATM = re.compile(r"^ATM WITHDRAWAL-(?P<where>[^/]+?)(?:\s+ATM\s*\d*)?/", re.IGNORECASE)
_FIP = re.compile(r"^FIP:(?:MB:)?[A-Z]+/(?P<who>[^/]+)/?(?P<rest>.*)$")
_MOBILE = re.compile(r"^FBNMOBILE:(?P<who>[^/]+)/?(?P<rest>.*)$")
# A card payment's alert: "T COLE OJO COLE     001421 2MP1B560 LANG".
_CARD = re.compile(r"^T (?P<who>.+?)\s{2,}")
_INWARD = re.compile(r"^(?:PA:UP\d+|CPWInward:\d+|ISW:\w+)/(?P<who>[^/]+)")

# What follows a name and is no note: FirstBank's echo of the name, or "None".
_NOT_A_NOTE = re.compile(r"^(?:FBNMOBILE:.*|Transfer (?:from|to) .*|None|NONE|)$")


def _with_note(who: str, rest: str) -> str:
    name = tidy_spaces(who)
    rest = tidy_spaces(rest.split("/")[0]) if rest else ""
    # "OLUWADAMILOLA DAVI/OLUWADAMILOLA DAVID": the second is the full name.
    if rest and rest.upper().startswith(name.upper()):
        return name_case(rest)
    if _NOT_A_NOTE.match(rest):
        return name_case(name)
    return f"{name_case(name)} · {name_case(rest)}"


def clean(narration: str) -> str:
    text = _REF.sub("", _SERIAL.sub("", narration.strip()))
    for pattern, shown in _FIXED:
        if pattern.search(text):
            return shown
    if m := _POS.match(text):
        return name_case(tidy_spaces(m.group("who")))
    if m := _CARD.match(text):
        return name_case(tidy_spaces(m.group("who")))
    if m := _ATM.match(text):
        return f"ATM withdrawal · {name_case(tidy_spaces(m.group('where')))}"
    if m := _FIP.match(text):
        return _with_note(m.group("who"), m.group("rest"))
    if m := _MOBILE.match(text):
        return _with_note(m.group("who"), m.group("rest"))
    if m := _INWARD.match(text):
        return name_case(tidy_spaces(m.group("who")))
    return name_case(tidy_spaces(text))


register_cleaner("firstbank", clean)
