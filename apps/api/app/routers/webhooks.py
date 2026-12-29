# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""
Webhooks router — receives bank alert emails forwarded by the Cloudflare
email-worker.

CRITICAL: Always verify the shared secret before processing any payload.
"""

from __future__ import annotations

import logging
import secrets

from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from slowapi.util import get_remote_address
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.limiter import limiter
from app.models.user import User
from app.services.email_origin import proven_domains
from app.services.email_text import text_of
from app.services.plans import works_for
from app.services.webhook import (
    genuine_sender,
    handle_email_alert,
    handle_gmail_verification,
    handle_pdf_attachments,
    note_forwarding,
)

logger = logging.getLogger(__name__)
router = APIRouter()


# ─── Endpoint ─────────────────────────────────────────────────────────────────


@router.post("/bank-alerts", status_code=status.HTTP_200_OK)
@limiter.limit("300/minute", key_func=get_remote_address)
async def bank_alert_webhook(
    request: Request,
    x_monimata_secret: str = Header(default="", alias="x-monimata-secret"),
    db: Session = Depends(get_db),
) -> dict:
    """
    Receives parsed bank-alert emails forwarded by the Cloudflare email-worker.

    Payload shape (set by the email-worker):
        { "to": str, "from": str|null, "authentication": str|null,
          "subject": str|null, "body": str|null, "html": str|null, "attachments": [...] }

    ``from`` is the address the email names as its sender, and ``authentication``
    is Cloudflare's own word on which domains it really came from.
    """
    # ── Auth ──────────────────────────────────────────────────────────────────
    if not settings.BANK_ALERT_WEBHOOK_SECRET:
        logger.error("bank_alert_webhook: BANK_ALERT_WEBHOOK_SECRET is not configured")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Not configured"
        )

    if not secrets.compare_digest(x_monimata_secret, settings.BANK_ALERT_WEBHOOK_SECRET):
        logger.warning("bank_alert_webhook: invalid secret — rejected")
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Unauthorized")

    # ── Parse payload ─────────────────────────────────────────────────────────
    data = await request.json()
    sender: str = (data.get("from") or "").strip()
    recipient: str = (data.get("to") or "").strip()
    body: str = data.get("body") or ""
    html: str = data.get("html") or ""

    attachments: list[dict] = data.get("attachments") or []
    pdf_attachments = [
        a
        for a in attachments
        if a.get("mimeType") in ["application/pdf", "application/octet-stream"]
    ]

    # ── Whose address it came to ──────────────────────────────────────────────
    username = recipient.split("@")[0].lower() if "@" in recipient else ""
    if not username:
        logger.warning("bank_alert_webhook: unparseable recipient")
        return {"status": "skipped", "reason": "invalid_recipient"}

    user = db.query(User).filter(User.username == username).first()
    if user is None:
        # Often a deleted account's address, still forwarded to. The answer is a
        # 200 so nothing is retried or reported, and the address isn't logged.
        logger.info("bank_alert_webhook: nobody has that address")
        return {"status": "skipped", "reason": "user_not_found"}

    # ── Who really sent it ────────────────────────────────────────────────────
    if "authentication" not in data:
        # An email worker from before it passed this on: every alert is lost.
        logger.error("bank_alert_webhook: the email worker sent no authentication results")
    proven = proven_domains(data.get("authentication"))

    # ── Gmail forwarding-verification intercept ───────────────────────────────
    gmail_result = handle_gmail_verification(sender, proven, recipient, body, html, user, db)
    if gmail_result is not None:
        return gmail_result

    if not body.strip():
        # Some banks send their alerts as HTML only.
        body = text_of(html)

    # ── Nothing is read for someone whose plans are all locked ────────────────
    if not works_for(db, str(user.id)):
        logger.info("bank_alert_webhook: no running plan or subscription — skipped")
        return {"status": "skipped", "reason": "no_access"}

    effective_sender = genuine_sender(sender, proven, user, body, html)
    if effective_sender is None:
        # A 200, so whoever wrote it learns nothing.
        logger.info("bank_alert_webhook: nothing proves who sent it — skipped")
        return {"status": "skipped", "reason": "not_genuine"}

    note_forwarding(db, user, proven)

    # ── PDF bank statement attachments ────────────────────────────────────────
    if pdf_attachments:
        pdf_result = handle_pdf_attachments(
            db, pdf_attachments, user, effective_sender, body, data.get("subject") or ""
        )
        if pdf_result is not None:
            return pdf_result

    # ── Email alert parsing ───────────────────────────────────────────────────
    return handle_email_alert(db, body, effective_sender, user)
