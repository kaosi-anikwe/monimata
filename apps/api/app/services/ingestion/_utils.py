# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Shared helpers used by all bank-specific parsers."""

from __future__ import annotations

import re
from datetime import timedelta, timezone
from decimal import Decimal, InvalidOperation

# West Africa Time — UTC+1, no DST.
WAT = timezone(timedelta(hours=1))

_AMOUNT_RE = re.compile(r"[\d,]+(?:\.\d{1,2})?")


def to_kobo(text: str | None) -> int | None:
    """Convert an amount string like '1,234.56' or '1234' to integer kobo.

    Returns ``None`` if ``text`` is absent or cannot be parsed.
    All amounts are in **kobo** (integer). ₦1,234.56 → 123456.
    """
    if not text:
        return None
    cleaned = text.replace(",", "").strip()
    try:
        return int(Decimal(cleaned) * 100)
    except (InvalidOperation, ValueError):
        return None
