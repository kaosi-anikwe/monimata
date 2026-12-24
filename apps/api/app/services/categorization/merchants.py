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

"""Who a Transaction was with, read from its Description.

``merchant_key`` is what Transactions with the same Merchant share: the
merchant list's name when it knows the Merchant, otherwise the Description's
own words for the other party. Two people with similar names are two
Merchants. Every Transaction keeps its key in ``Transaction.merchant``.

Also here: what a Description says it is, for the few that mean the same for
everyone (a bank's charges, cash withdrawn, a reversal).
"""

from __future__ import annotations

import json
import logging
import re
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any

from app.services.categorization.kinds import CategoryKind

logger = logging.getLogger(__name__)

# ── Cleaning a Description ───────────────────────────────────────────────────

_CLEAN_LEADING_RE = re.compile(
    r"^(?:TRF\s+(?:(?:FROM|FRM|TO)\s+)?|TRANSFER\s+(?:FROM|TO)\s+|"
    r"NIP\s+(?:(?:TRSF|TRF|TRANSFER)\s+(?:FROM|FRM|TO)\s+)?|"
    r"POS\s+PURCHASE\s+(?:AT\s+)?|ATM\s+WITHDRAWAL\s+(?:AT\s+)?|"
    r"DEBIT\s+ALERT[:\s]*|CREDIT\s+ALERT[:\s]*|NIBSS\s+INSTANT\s+PMT\s*)",
    re.IGNORECASE,
)
_CLEAN_TRAILING_RE = re.compile(
    r"\s*(?:VIA\s+(?:USSD|INTERNET(?:\s+BANKING)?|MOBILE(?:\s+APP)?|APP|"
    r"[A-Z]{2,5}\s+(?:MOBILE|APP|INTERNET))|ON\s+\d[\d:/\-\s]+)$",
    re.IGNORECASE,
)
_CLEAN_REF_RE = re.compile(
    r"\b(?:REF|SESN|TRAN|TXN|RRN|STAN|FT|FTN)[:/\s][\w/\-]+",
    re.IGNORECASE,
)
_CLEAN_ACCT_INLINE_RE = re.compile(r"\b(?:TO|FROM)\s+\d{6,}\b", re.IGNORECASE)
_CLEAN_LONG_NUM_RE = re.compile(r"\b\d{7,}\b")
_CLEAN_DATE_RE = re.compile(r"\b\d{1,2}[/\-]\d{1,2}[/\-]\d{2,4}\b")
_CLEAN_SPECIAL_RE = re.compile(r"[^a-z0-9\s&'\-]", re.IGNORECASE)
_CLEAN_SPACE_RE = re.compile(r"\s+")

_MAX_LEN = 255


def clean_narration(narration: str) -> str:
    """The Description without protocol words, references, account numbers and
    dates, in lowercase. Kept as ``Transaction.cleaned_narration``, which
    search and the AI tier read."""
    if not narration:
        return ""
    s = narration
    s = _CLEAN_LEADING_RE.sub("", s)
    s = _CLEAN_REF_RE.sub("", s)
    s = _CLEAN_TRAILING_RE.sub("", s)
    s = _CLEAN_ACCT_INLINE_RE.sub("", s)
    s = _CLEAN_DATE_RE.sub("", s)
    s = _CLEAN_LONG_NUM_RE.sub("", s)
    s = _CLEAN_TRAILING_RE.sub("", s)
    s = _CLEAN_SPECIAL_RE.sub(" ", s)
    s = s.lower()
    s = _CLEAN_SPACE_RE.sub(" ", s).strip()
    return s[:_MAX_LEN]


# ── The merchant list ────────────────────────────────────────────────────────


@dataclass(frozen=True)
class Merchant:
    """An entry of the merchant list. ``name`` is what a row shows, when the
    entry stands for one merchant."""

    kind: CategoryKind
    name: str | None = None


def _load_merchants() -> list[tuple[re.Pattern[str], Merchant]]:
    """The merchant list, longest key first so "jumia food" is tried before
    "jumia". Keys match whole words, with a plural or number after longer ones
    ("tantalizer" finds "tantalizers"; "glo" doesn't find "gloria")."""
    path = Path(__file__).parent / "global_merchants.json"
    try:
        raw: dict[str, Any] = json.loads(path.read_text(encoding="utf-8"))
        entries = [
            (k.lower(), Merchant(CategoryKind(v["kind"]), v.get("name")))
            for k, v in raw.items()
            if not k.startswith("_")
        ]
    except Exception:
        logger.exception("Failed to load global_merchants.json -- merchant tier disabled")
        return []
    entries.sort(key=lambda e: len(e[0]), reverse=True)
    return [
        (
            # "_" and "+" are lost in cleaning, so a key's are matched as spaces.
            re.compile(
                rf"(?<![a-z0-9]){re.escape(re.sub(r'[_+]+', ' ', key).strip())}"
                rf"(?:s|\d+)?(?![a-z0-9])"
            ),
            merchant,
        )
        for key, merchant in entries
    ]


_MERCHANTS: list[tuple[re.Pattern[str], Merchant]] = _load_merchants()


# By the key their Transactions share (``merchant_key``).
_KINDS = {m.name.lower(): m.kind for _, m in reversed(_MERCHANTS) if m.name}


def kind_of(merchant: str) -> CategoryKind | None:
    """What a listed Merchant is for, by its key."""
    return _KINDS.get(merchant)


def merchants_in(text: str) -> list[Merchant]:
    """The merchant list's entries found in ``text``, most specific first."""
    text = text.lower()
    return [merchant for pattern, merchant in _MERCHANTS if pattern.search(text)]


@lru_cache(maxsize=4096)
def merchant_name(text: str) -> str | None:
    """The display name of the merchant ``text`` names, when the list knows it."""
    return next((m.name for m in merchants_in(text) if m.name), None)


# ── A Transaction's Merchant ─────────────────────────────────────────────────


def _parts(tx: Any) -> tuple[str, str]:
    """The Description's words for the other party, and the sender's note, which
    can name a merchant the money didn't go to ("Ada Obi · Netflix")."""
    from app.services.ingestion import display_description

    # A draft the user is still typing has no account yet.
    slug = tx.account.bank_slug if tx.account is not None else None
    typed = tx.source in (None, "manual", "system")
    shown = tx.narration if typed else display_description(slug, tx.narration)
    who, _, note = shown.partition(" · ")
    # A bank without a cleaner of its own: its text as written.
    if not typed and shown == tx.narration:
        who = clean_narration(who) or who
    return who, note


def party_of(tx: Any) -> str:
    return _parts(tx)[0]


def note_of(tx: Any) -> str:
    """The sender's note and the user's own memo."""
    return " ".join(filter(None, (_parts(tx)[1], tx.memo)))


def merchant_key(tx: Any) -> str | None:
    """What this Transaction shares with others of the same Merchant. None when
    its Description says nothing."""
    if tx.source == "system":
        return None
    who = party_of(tx)
    key = merchant_name(who) or clean_narration(who) or who
    return _CLEAN_SPACE_RE.sub(" ", key).strip().lower()[:_MAX_LEN] or None


# ── What a Description says it is ────────────────────────────────────────────

_CHARGE = re.compile(
    r"\b(?:"
    r"sms(?:\s+alert)?\s+(?:charge|fee)s?"
    r"|(?:electronic\s+)?money\s+transfer\s+levy|emtl"
    r"|transfer\s+(?:levy|charge|fee)s?"
    r"|stamp\s+duty"
    r"|(?:card|account|acct|a/c)\s+(?:maintenance|mntce|mtce|maint)"
    r"|(?:nip|fip|neft|rtgs)\s+(?:charge|fee)s?"
    r"|(?:charge|fee)s?\s+vat|vat\s+on"
    r")\b|^(?:bank\s+)?(?:charge|fee|commission)s?(?:\s+(?:and\s+)?vat)?$|^vat$",
    re.IGNORECASE,
)
_WITHDRAWAL = re.compile(
    r"\batm\b.*\b(?:withdrawal|wdl|cash)\b|\bcash\s+(?:withdrawal|wdl)\b", re.IGNORECASE
)
_REVERSAL = re.compile(r"\b(?:reversal|reversed|rvsl|refund(?:ed)?)\b", re.IGNORECASE)


def is_bank_charge(tx: Any) -> bool:
    """A transfer fee, its VAT, an SMS alert fee, card maintenance or the
    transfer levy: what it's for is the same for everyone."""
    typed = tx.source in (None, "manual", "system")
    return tx.type == "debit" and not typed and _CHARGE.search(party_of(tx)) is not None


def is_withdrawal(tx: Any) -> bool:
    """Cash taken out of a bank account."""
    return tx.type == "debit" and _WITHDRAWAL.search(tx.narration) is not None


def says_reversal(tx: Any) -> bool:
    """The bank calls it money coming back."""
    return tx.type == "credit" and _REVERSAL.search(tx.narration) is not None


def known_kinds(tx: Any) -> list[CategoryKind]:
    """What the merchant list says the Merchant is for, most specific first."""
    return list(dict.fromkeys(m.kind for m in merchants_in(party_of(tx))))
