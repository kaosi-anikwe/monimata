"""
Business logic for the bank-alert webhook.

Extracted from ``app.routers.webhooks`` so the router only handles HTTP
concerns (auth, payload parsing, rate-limiting) and delegates here.
"""

from __future__ import annotations

import base64
import logging
import re
from datetime import UTC, datetime

import sentry_sdk
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.bank_account import BankAccount
from app.models.transaction import Transaction, TransactionSource
from app.models.user import User
from app.services.email import send_email
from app.services.expected import give_way, stand_in_for
from app.services.held_alerts import Placement, account_number, hold, place
from app.services.ingestion import (
    UnsupportedBankError,
    parse_email_alert,
    probe_email_content,
)
from app.services.ingestion.registry import get_bank_by_email_domain
from app.services.plans import member_plan_ids
from app.services.statements import already_on_statement, open_statement, start_reading
from app.ws_manager import notify_plan

logger = logging.getLogger(__name__)

# ─── Compiled patterns ───────────────────────────────────────────────────────

# Matches the "From:" line inside a forwarded-message block, e.g.:
#   From: OPay <no-reply@opay-nigeria.com>
#   From: no-reply@opay-nigeria.com
FORWARDED_FROM_RE = re.compile(
    r"^From:\s+(?:[^<\n]*<)?([a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,})>?\s*$",
    re.MULTILINE,
)

# Gmail sends a confirmation email to new forwarding addresses.  We detect it
# by looking for the accounts.google.com confirmation URL.
GMAIL_VERIFICATION_RE = re.compile(
    r"(https://mail\.google\.com/mail/vf-[^\s]+)",
    re.IGNORECASE,
)
# The requester address lives in the body: "anikwehenryasa@gmail.com has requested …"
GMAIL_REQUESTER_RE = re.compile(
    r"^([a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,})\s+has requested",
    re.MULTILINE,
)


# ─── Sender resolution ───────────────────────────────────────────────────────


def resolve_sender(direct_sender: str, body: str, html: str = "") -> str:
    """
    Return the effective bank sender email.

    Four strategies, tried in order:

    1. Direct match — the webhook ``from`` field is already a known bank domain.
    2. Content probe — try all registered parsers against the body.
    3. Manual-forward scan — look for a ``From:`` header line inside a
       forwarded-message block.
    4. HTML domain scan — when body is empty/unhelpful (e.g. FirstBank
       statement emails that only have HTML content), extract email addresses
       from the HTML and check for known bank domains.
    """
    if get_bank_by_email_domain(direct_sender) is not None:
        return direct_sender

    result = probe_email_content(body)
    if result is not None:
        _, representative_domain = result
        synthetic = f"no-reply@{representative_domain}"
        logger.debug(
            "resolve_sender: content probe matched domain=%s for sender=%s",
            representative_domain,
            direct_sender,
        )
        return synthetic

    for m in FORWARDED_FROM_RE.finditer(body):
        candidate = m.group(1).lower()
        if get_bank_by_email_domain(candidate) is not None:
            logger.debug(
                "resolve_sender: resolved forwarded sender %s → %s",
                direct_sender,
                candidate,
            )
            return candidate

    # Fallback: scan HTML for known bank domains.  Covers emails like
    # FirstBank statements that have body=null and all content in HTML.
    # Bank domains may appear as email addresses (user@bank.com) or in URLs
    # (https://www.bank.com), so we check the raw HTML text directly against
    # every registered bank domain.
    if html:
        bank = get_bank_by_email_domain(html)
        if bank is not None:
            synthetic = f"no-reply@{next(iter(bank.email_domains), bank.slug)}"
            logger.debug(
                "resolve_sender: HTML domain scan matched bank=%s for sender=%s",
                bank.slug,
                direct_sender,
            )
            return synthetic

    return direct_sender


# ─── Account lookup ──────────────────────────────────────────────────────────


# ─── Gmail verification ──────────────────────────────────────────────────────


def handle_gmail_verification(
    sender: str,
    recipient: str,
    body: str,
    html: str,
    user: User | None = None,
    db: Session | None = None,
) -> dict | None:
    """
    Detect and handle Gmail forwarding-verification emails.

    Returns a response dict if handled, or None to continue normal processing.
    """
    is_google = "forwarding-noreply@google.com" in sender.lower()

    if is_google:
        logger.info(
            "gmail_verification: Gmail forwarding email from %s — checking for verification link",
            sender,
        )
        link_match = GMAIL_VERIFICATION_RE.search(body) or GMAIL_VERIFICATION_RE.search(html)
    else:
        link_match = GMAIL_VERIFICATION_RE.search(body)

    if link_match:
        verification_url = link_match.group(1)
        requester_match = GMAIL_REQUESTER_RE.search(body) or GMAIL_REQUESTER_RE.search(html)
        requester = requester_match.group(1) if requester_match else sender

        logger.info(
            "gmail_verification: Gmail forwarding verification for recipient=%s requester=%s",
            recipient,
            requester,
        )

        if requester:
            email_body = (
                f"Hi,\n\n"
                f"To complete Gmail forwarding setup to {recipient}, click the link below:\n\n"
                f"{verification_url}\n\n"
                f"If you did not request this, you can safely ignore this email.\n\n"
                f"— MoniMata"
            )
            sent = send_email(
                to=requester,
                subject="Complete your Gmail forwarding setup for MoniMata",
                body=email_body,
            )
            if not sent:
                logger.error(
                    "gmail_verification: failed to forward Gmail verification to %s", requester
                )

        if user is not None and db is not None:
            # Setting up bank alerts has started.
            user.forwarding_requested_at = datetime.now(UTC)
            db.commit()
        return {"status": "ok", "reason": "gmail_verification_forwarded"}

    if is_google:
        logger.info(
            "gmail_verification: unrecognised Google system email from=%s — skipped", sender
        )
        return {"status": "skipped", "reason": "google_system_email"}

    return None


# ─── PDF statement handling ──────────────────────────────────────────────────


def handle_pdf_attachments(
    db: Session,
    pdf_attachments: list[dict],
    user: User,
    effective_sender: str,
    body: str,
    subject: str = "",
) -> dict | None:
    """Read the bank statements attached to a forwarded email.

    Returns a response dict when the email carried a statement, or None to go
    on to reading it as an alert.
    """
    accounts = (
        db.query(BankAccount)
        .filter(BankAccount.plan_id.in_(member_plan_ids(str(user.id))))
        .order_by(BankAccount.created_at)
        .all()
    )
    outcome: dict | None = None
    unread = False
    for att in pdf_attachments:
        try:
            content = base64.b64decode(att["content"])
        except Exception:
            logger.warning("handle_pdf_attachments: could not decode PDF attachment")
            continue
        opened = open_statement(content, accounts, body)
        if opened is None:
            unread = True
            continue
        account = next(
            (
                a
                for a in accounts
                if a.bank_slug == opened.bank_slug and account_number(a) == opened.account_number
            ),
            None,
        )
        if account is None:
            unread = True
            continue
        if account.closed_at is not None:
            # Banks go on sending statements for an account closed in MoniMata.
            outcome = outcome or {"status": "skipped", "reason": "account_closed"}
            continue
        try:
            start_reading(
                db,
                content,
                att.get("filename") or "statement.pdf",
                opened,
                account,
                str(user.id),
            )
        except Exception:
            logger.exception("handle_pdf_attachments: failed to queue the statement")
            return {"status": "error", "reason": "task_enqueue_failed"}
        logger.info(
            "handle_pdf_attachments: statement queued bank=%s account=%s user=%s",
            opened.bank_slug,
            account.id,
            user.id,
        )
        outcome = {"status": "accepted"}

    if outcome is not None:
        return outcome
    bank = get_bank_by_email_domain(effective_sender)
    if unread and bank and "statement" in bank.channels and "statement" in subject.lower():
        # A locked statement for an account MoniMata doesn't have looks the
        # same as one it can't read, so the Update covers both.
        try:
            from app.services.nudge_engine import send_statement_failed_push

            send_statement_failed_push(db, user, bank.display_name)
        except Exception:
            logger.exception("handle_pdf_attachments: send_statement_failed_push failed")
        return {"status": "skipped", "reason": "statement_not_read"}
    return None


# ─── Email-alert handling ────────────────────────────────────────────────────


def handle_email_alert(
    db: Session,
    data: dict,
    body: str,
    sender: str,
    effective_sender: str,
    recipient: str,
    user: User,
) -> dict:
    """Parse an email-alert body, deduplicate, insert a transaction, and enqueue categorisation."""
    try:
        alert = parse_email_alert(body, sender=effective_sender)
    except UnsupportedBankError:
        logger.warning("handle_email_alert: unsupported bank sender=%s", effective_sender)
        return {"status": "skipped", "reason": "unsupported_bank"}
    except ValueError:
        sentry_sdk.set_context(
            "alert_details",
            {"subject": data.get("subject"), "sender": sender, "recipient": recipient},
        )
        sentry_sdk.capture_message("Email parser failed for bank alert", level="warning")
        logger.warning(
            "handle_email_alert: parsing failed — from=%s subject=%s",
            sender,
            data.get("subject"),
        )
        return {"status": "skipped", "reason": "parsing_failed"}

    logger.info(
        "handle_email_alert: parsed %s of %d milliunits from=%s ref=%s",
        alert.transaction_type,
        alert.amount,
        sender,
        alert.transaction_ref,
    )

    # Resolve institution → BankAccount.
    bank_info = get_bank_by_email_domain(effective_sender)
    if bank_info is None:
        logger.warning("handle_email_alert: unrecognised sender=%s", effective_sender)
        return {"status": "skipped", "reason": "unknown_sender"}

    tx_date = alert.transaction_date or datetime.now(UTC)
    narration = alert.narration or f"{bank_info.display_name} {alert.transaction_type.capitalize()}"

    placement = place(db, str(user.id), bank_info.slug, alert.account_last4)
    account = placement.account
    if account is not None and alert.currency != account.currency:
        # A domiciliary account at the same bank: it isn't this one.
        placement = Placement(reason="unknown")
        account = None
    if account is None:
        held = hold(
            db,
            user,
            placement,
            bank_slug=bank_info.slug,
            digits=alert.account_last4,
            type_=alert.transaction_type,
            amount=alert.amount,
            balance_after=alert.balance,
            currency=alert.currency,
            narration=narration,
            external_ref=alert.transaction_ref,
            date=tx_date,
        )
        logger.info(
            "handle_email_alert: held (%s) %s alert for user=%s",
            placement.reason,
            bank_info.slug,
            user.id,
        )
        return {
            "status": "held" if held else "skipped",
            "reason": placement.reason if held else "duplicate",
        }

    # Deduplicate via external_ref.
    if alert.transaction_ref:
        existing = (
            db.query(Transaction)
            .filter(
                Transaction.account_id == str(account.id),
                Transaction.external_ref == alert.transaction_ref,
            )
            .first()
        )
        if existing:
            logger.info(
                "handle_email_alert: duplicate ref=%s account=%s — skipped",
                alert.transaction_ref,
                account.id,
            )
            return {"status": "skipped", "reason": "duplicate"}

    signed_amount = -alert.amount if alert.transaction_type == "debit" else alert.amount
    if already_on_statement(
        db, account, amount=signed_amount, when=tx_date, ref=alert.transaction_ref
    ):
        db.commit()
        logger.info("handle_email_alert: account=%s — already on a statement", account.id)
        return {"status": "skipped", "reason": "duplicate"}

    from app.services.categorization import clean_narration  # avoid circular at module level

    # What was here ahead of the bank gives way to its alert.
    tx, maybe = stand_in_for(db, account, amount=signed_amount, when=tx_date, narration=narration)
    was_expected = tx is not None
    if tx is None:
        tx = Transaction(
            plan_id=account.plan_id,
            created_by=str(user.id),
            account_id=str(account.id),
            amount=signed_amount,
            type=alert.transaction_type,
            narration=narration,
            cleaned_narration=clean_narration(narration),
            source=TransactionSource.bank_alert,
            possible_duplicate_of=maybe.id if maybe else None,
        )
        db.add(tx)
    else:
        give_way(tx, TransactionSource.bank_alert, narration)
        tx.created_by = tx.created_by or str(user.id)
    tx.date = tx_date
    tx.balance_after = alert.balance
    tx.external_ref = alert.transaction_ref
    if was_expected:
        # When the alert came, for the account's alert status.
        tx.created_at = datetime.now(UTC)

    account.last_synced_at = datetime.now(UTC)

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        logger.info(
            "handle_email_alert: concurrent duplicate ref=%s — skipped",
            alert.transaction_ref,
        )
        return {"status": "skipped", "reason": "duplicate"}

    db.refresh(tx)

    # Send immediate transaction push.
    try:
        from app.services.nudge_engine import send_transaction_received_push

        send_transaction_received_push(
            db,
            user,
            plan_id=str(account.plan_id),
            transaction_id=str(tx.id),
            bank_name=bank_info.display_name,
            amount=alert.amount,
            transaction_type=alert.transaction_type,
            narration=narration,
            balance=alert.balance,
        )
    except Exception:
        logger.exception("handle_email_alert: send_transaction_received_push failed")

    # Enqueue categorisation. A Transfer has no category, and a repeat has the
    # one before's.
    if tx.transfer_id is None and tx.category_id is None and not tx.is_split:
        try:
            from app.worker.tasks import categorize_transactions

            categorize_transactions.delay([tx.id])  # type: ignore[attr-defined]
        except Exception:
            logger.exception("handle_email_alert: failed to enqueue categorize_transactions")

    # Push WebSocket invalidation.
    notify_plan(db, account.plan_id, ["transactions", "budget", "accounts"])

    logger.info(
        "handle_email_alert: created transaction=%s user=%s account=%s amount=%d",
        tx.id,
        user.id,
        account.id,
        signed_amount,
    )
    return {"status": "ok", "transaction_id": tx.id}
