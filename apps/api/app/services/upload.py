# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""What kind of file the user uploaded."""

from __future__ import annotations


def detect_mime(content: bytes) -> str | None:
    """Return the MIME type inferred from *content* magic bytes, or ``None``.

    We do **not** trust the ``Content-Type`` header because mobile HTTP
    clients often set it from the file extension, which can be wrong or
    missing.  Checking the actual bytes is the only reliable approach.

    Recognised signatures
    ---------------------
    - ``FF D8 FF``               → image/jpeg
    - ``89 50 4E 47``            → image/png
    - ``52 49 46 46 … 57 45 42 50`` → image/webp  (RIFF…WEBP)
    - ``25 50 44 46``            → application/pdf (%PDF)
    """
    if content[:3] == b"\xff\xd8\xff":
        return "image/jpeg"
    if content[:4] == b"\x89PNG":
        return "image/png"
    if content[:4] == b"RIFF" and content[8:12] == b"WEBP":
        return "image/webp"
    if content[:4] == b"%PDF":
        return "application/pdf"
    return None
