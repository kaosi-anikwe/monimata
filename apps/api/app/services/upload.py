"""
Business logic for user-initiated receipt uploads. Statements are in
``app.services.statements``.

Extracted from ``app.routers.uploads`` so the router only handles HTTP
concerns (auth, file reading, rate-limiting) and delegates here.
"""

from __future__ import annotations

import base64
import logging
from typing import cast

logger = logging.getLogger(__name__)


# ─── MIME detection ──────────────────────────────────────────────────────────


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


# ─── Receipt processing ─────────────────────────────────────────────────────


def enqueue_receipt(content: bytes, user_id: str, plan_id: str) -> None:
    """Base64-encode *content* and dispatch the ``process_receipt`` Celery task.

    Raises on enqueue failure so the caller can return an appropriate HTTP error.
    """
    image_b64 = base64.b64encode(content).decode()
    from app.worker.celery_app import CeleryTask
    from app.worker.tasks import process_receipt

    cast(CeleryTask, process_receipt).delay(image_b64, user_id, plan_id)

    logger.info("enqueue_receipt: queued user=%s size=%d", user_id, len(content))
