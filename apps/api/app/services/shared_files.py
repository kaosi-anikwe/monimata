# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""Files shared to MoniMata from another app: receipts, and statement PDFs.

Whoever shares one is told "Sent to MoniMata" and stays where they were, so
nobody is there to choose what it is, whose, or in which Plan. That's found from
the file, and a push says how it went, even in quiet hours: they're using the
phone. A receipt's Transaction is added as a bank alert's is. The file is never
kept.
"""

from __future__ import annotations

import logging
from typing import cast

from sqlalchemy.orm import Session

from app.core.deps import plan_is_covered
from app.models.bank_account import BankAccount
from app.models.user import User
from app.services import receipts
from app.services.held_alerts import account_number
from app.services.ingestion import ParsedReceipt, read_receipt
from app.services.nudge_engine import send_receipt_duplicate_push, send_shared_file_failed_push
from app.services.plans import member_plan_ids
from app.services.statements import OpenedStatement, open_statement, start_reading
from app.services.upload import detect_mime
from app.ws_manager import notify_plan

logger = logging.getLogger(__name__)


def read(db: Session, user: User, content: bytes) -> None:
    """Find out what the file is, and bring it in."""
    mime = detect_mime(content)
    plans = [str(p) for p in db.scalars(member_plan_ids(str(user.id))) if plan_is_covered(db, p)]
    if not plans:
        send_shared_file_failed_push(db, user, "no_access")
        return
    if mime == "application/pdf":
        accounts = (
            db.query(BankAccount)
            .filter(BankAccount.plan_id.in_(plans))
            .order_by(BankAccount.created_at)
            .all()
        )
        opened = open_statement(content, accounts)
        if opened is not None:
            _statement(db, user, content, opened, accounts)
            return
    receipt = read_receipt(content) if mime else None
    if receipt is None:
        send_shared_file_failed_push(db, user, "unreadable")
        return
    _receipt(db, user, receipt, plans)


def _statement(
    db: Session,
    user: User,
    content: bytes,
    opened: OpenedStatement,
    accounts: list[BankAccount],
) -> None:
    whose = [
        a
        for a in accounts
        if a.bank_slug == opened.bank_slug and account_number(a) == opened.account_number
    ]
    account = next((a for a in whose if a.closed_at is None), None)
    if account is not None:
        start_reading(db, content, "statement.pdf", opened, account, str(user.id), asked=True)
    elif whose:
        closed = whose[0].alias or whose[0].account_name
        send_shared_file_failed_push(db, user, "closed", kind="statement", account=closed)
    else:
        send_shared_file_failed_push(db, user, "no_account", kind="statement")


def _receipt(db: Session, user: User, receipt: ParsedReceipt, plans: list[str]) -> None:
    from app.worker.celery_app import CeleryTask
    from app.worker.tasks import categorize_transactions

    try:
        found = receipts.place(db, plans, receipt, user_id=str(user.id))
    except receipts.ReceiptError as why:
        send_shared_file_failed_push(
            db,
            user,
            "closed" if why.closed else "several" if why.several else "no_account",
            kind="receipt",
            account=why.closed or why.several or "",
        )
        return
    # The same receipt can be shared twice, at the same moment.
    db.query(BankAccount).filter(BankAccount.id == found.account.id).with_for_update().one()
    plan_id = str(found.account.plan_id)
    known = receipts.already_here(db, found)
    if known is not None:
        receipts.settle(known, found)
        db.commit()
        send_receipt_duplicate_push(db, user, abs(found.amount), str(known.id), plan_id=plan_id)
    else:
        tx = receipts.add(db, found, str(user.id))
        db.commit()
        # Filed first, so the push says where it went.
        cast(CeleryTask, categorize_transactions).delay([str(tx.id)], asked_by=str(user.id))
    notify_plan(db, plan_id, ["transactions", "budget", "accounts", "nudges"])
