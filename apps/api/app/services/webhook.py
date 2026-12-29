# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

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

from app.core import clock
from app.models.bank_account import BankAccount
from app.models.transaction import Transaction, TransactionSource
from app.models.user import User
from app.services.email import send_email
from app.services.email_origin import is_from
from app.services.expected import give_way, reported_before, stand_in_for
from app.services.held_alerts import Placement, account_number, hold, place
from app.services.ingestion import (
    ParsedTransaction,
    UnsupportedBankError,
    parse_email_alert,
    probe_email_content,
)
from app.services.ingestion.registry import BankInfo, bank_that_sent, get_bank_by_email_domain
from app.services.plans import is_running, member_plan_ids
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
GMAIL_FORWARDING_SENDER = "forwarding-noreply@google.com"
# The requester address lives in the body: "ada@example.com has requested …"
GMAIL_REQUESTER_RE = re.compile(
    r"^([a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,})\s+has requested",
    re.MULTILINE,
)


# ─── Sender resolution ───────────────────────────────────────────────────────


def domain_of(address: str) -> str:
    """The part of an email address that says which bank, not who: the only
    part of one that goes in a log."""
    return address.rpartition("@")[2].strip("<> ").lower()


def senders_bank(bank: BankInfo) -> str:
    """An address of *bank*'s, for finding its parser."""
    return f"no-reply@{next(iter(bank.email_domains), bank.slug)}"


def bank_in_forwarded(body: str, html: str = "") -> str:
    """The bank whose alert the user forwarded by hand, as an address of its
    own, or "" when it's none MoniMata knows.

    Only for an email proven to be the user's: this goes by what it says. Three
    ways, in order:

    1. Content probe: try all registered parsers against the body.
    2. The ``From:`` line inside the forwarded-message block.
    3. HTML domain scan, for an email whose text is empty (such as FirstBank's
       statements): any registered bank domain in the HTML.
    """
    result = probe_email_content(body)
    if result is not None:
        return senders_bank(result[0])

    for m in FORWARDED_FROM_RE.finditer(body):
        candidate = m.group(1).lower()
        if get_bank_by_email_domain(candidate) is not None:
            return candidate

    bank = get_bank_by_email_domain(html) if html else None
    return senders_bank(bank) if bank else ""


def genuine_sender(
    sender: str, proven: frozenset[str], user: User, body: str, html: str
) -> str | None:
    """The bank an email is from, as an address of its own; "" when the user
    forwarded something that isn't a bank's; ``None`` when nobody can say who
    wrote it.

    Knowing a Forwarding Address is enough to write to it, so an alert counts
    in two cases only: the bank signed it, and a Gmail filter forwards it with
    that signature whole; or the user forwarded it by hand, from their own
    address, which replaces the bank's signature with theirs.
    """
    if bank := bank_that_sent(proven):
        return senders_bank(bank)
    if is_from(user.email, sender, proven):
        return bank_in_forwarded(body, html)
    if claimed := bank_that_sent([domain_of(sender)]):
        # A forgery, or a bank that stopped signing its alerts, or signs them
        # in another name: that one stops reaching users, so it's reported.
        sentry_sdk.set_context("alert_details", {"bank": claimed.slug, "signed": bool(proven)})
        sentry_sdk.capture_message("A bank's alert came without its signature", level="warning")
    return None


# ─── Gmail verification ──────────────────────────────────────────────────────


def handle_gmail_verification(
    sender: str,
    proven: frozenset[str],
    recipient: str,
    body: str,
    html: str,
    user: User,
    db: Session,
) -> dict | None:
    """
    Detect and handle Gmail forwarding-verification emails.

    Returns a response dict if handled, or None to continue normal processing.
    Only Google's own count: the link goes on to an address the email names.
    """
    if not is_from(GMAIL_FORWARDING_SENDER, sender, proven):
        return None

    link_match = GMAIL_VERIFICATION_RE.search(body) or GMAIL_VERIFICATION_RE.search(html)
    if link_match is None:
        logger.info("gmail_verification: unrecognised Google system email — skipped")
        return {"status": "skipped", "reason": "google_system_email"}

    logger.info("gmail_verification: Gmail forwarding verification")
    requester_match = GMAIL_REQUESTER_RE.search(body) or GMAIL_REQUESTER_RE.search(html)
    sent = requester_match is not None and send_email(
        requester_match.group(1),
        "forwarding-setup",
        ADDRESS=recipient,
        LINK=link_match.group(1),
    )
    if not sent:
        logger.error("gmail_verification: failed to forward Gmail verification")

    # Setting up bank alerts has started.
    user.forwarding_requested_at = datetime.now(UTC)
    db.commit()
    return {"status": "ok", "reason": "gmail_verification_forwarded"}


def note_forwarding(db: Session, user: User, proven: frozenset[str]) -> None:
    """The user's forwarding works, once a bank's own email comes through it.
    One they forwarded by hand is signed by their mail provider instead."""
    if user.forwarding_worked_at is None and bank_that_sent(proven):
        user.forwarding_worked_at = datetime.now(UTC)
        db.commit()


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
        if not is_running(db, str(account.plan_id)):
            outcome = outcome or {"status": "skipped", "reason": "plan_locked"}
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


def _moment(alert: ParsedTransaction) -> datetime:
    """When it happened. An alert with only the day comes as it happens, so it's
    now, unless it's of an earlier day and the user forwarded it since."""
    now = datetime.now(UTC)
    when = alert.transaction_date
    if when is None or (alert.day_only and clock.local_date(when) >= clock.local_date(now)):
        return now
    return when


def handle_email_alert(
    db: Session,
    body: str,
    effective_sender: str,
    user: User,
) -> dict:
    """Parse an email-alert body, deduplicate, insert a transaction, and enqueue categorisation."""
    try:
        alert = parse_email_alert(body, sender=effective_sender)
    except UnsupportedBankError:
        logger.warning("handle_email_alert: unsupported bank %s", domain_of(effective_sender))
        return {"status": "skipped", "reason": "unsupported_bank"}
    except ValueError:
        # Not the subject: banks put the amount in it.
        sentry_sdk.set_context("alert_details", {"bank": domain_of(effective_sender)})
        sentry_sdk.capture_message("Email parser failed for bank alert", level="warning")
        logger.warning("handle_email_alert: parsing failed — from=%s", domain_of(effective_sender))
        return {"status": "skipped", "reason": "parsing_failed"}

    logger.info(
        "handle_email_alert: parsed alert from=%s ref=%s",
        domain_of(effective_sender),
        alert.transaction_ref,
    )

    # Resolve institution → BankAccount.
    bank_info = get_bank_by_email_domain(effective_sender)
    if bank_info is None:
        logger.warning("handle_email_alert: unrecognised bank %s", domain_of(effective_sender))
        return {"status": "skipped", "reason": "unknown_sender"}

    tx_date = _moment(alert)
    narration = alert.narration or f"{bank_info.display_name} {alert.transaction_type.capitalize()}"

    placement = place(db, str(user.id), bank_info.slug, alert.account_last4)
    if placement.locked:
        logger.info("handle_email_alert: its plan is locked — skipped")
        return {"status": "skipped", "reason": "plan_locked"}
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

    signed_amount = -alert.amount if alert.transaction_type == "debit" else alert.amount
    # Two members can forward a joint account's alert at the same moment.
    db.query(BankAccount).filter(BankAccount.id == account.id).with_for_update().one()
    if reported_before(
        db,
        account,
        amount=signed_amount,
        when=tx_date,
        balance=alert.balance,
        narration=narration,
        ref=alert.transaction_ref,
        user_id=str(user.id),
    ):
        account.known_alert_at = datetime.now(UTC)
        db.commit()
        logger.info("handle_email_alert: account=%s — already here", account.id)
        return {"status": "skipped", "reason": "duplicate"}
    if already_on_statement(
        db, account, amount=signed_amount, when=tx_date, ref=alert.transaction_ref
    ):
        account.known_alert_at = datetime.now(UTC)
        db.commit()
        logger.info("handle_email_alert: account=%s — already on a statement", account.id)
        return {"status": "skipped", "reason": "duplicate"}

    from app.services.categorization import clean_narration  # avoid circular at module level

    # What was here ahead of the bank gives way to its alert.
    tx, maybe = stand_in_for(db, account, amount=signed_amount, when=tx_date, narration=narration)
    was_expected = tx is not None
    # A repeat had its push the day MoniMata added it.
    told_already = tx is not None and tx.from_repeat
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
    # A receipt's reference stays when the alert has none.
    tx.external_ref = alert.transaction_ref or tx.external_ref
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

    # File it, then push it, so the push says where it went.
    try:
        from app.worker.tasks import categorize_transactions

        categorize_transactions.delay(  # type: ignore[attr-defined]
            [tx.id], push=not told_already
        )
    except Exception:
        logger.exception("handle_email_alert: failed to enqueue categorize_transactions")

    # Push WebSocket invalidation.
    notify_plan(db, account.plan_id, ["transactions", "budget", "accounts"])

    logger.info(
        "handle_email_alert: created transaction=%s user=%s account=%s",
        tx.id,
        user.id,
        account.id,
    )
    return {"status": "ok", "transaction_id": tx.id}
