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

"""
Uploads router — user-initiated file uploads for transaction import.

Endpoints
─────────
  POST /uploads/receipt     Import a single transaction from a receipt image or PDF.
  POST /uploads/statement   Import transactions from a bank statement PDF.

Both endpoints accept an authenticated file upload, validate the file via
magic bytes, and dispatch a Celery background task.  The client receives
``{"status": "accepted"}`` immediately; transactions appear once processing
completes.
"""

from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import CurrentPlan, get_current_plan
from app.core.limiter import limiter
from app.models.bank_account import BankAccount
from app.services.held_alerts import account_number
from app.services.statements import open_statement, start_reading
from app.services.upload import detect_mime, enqueue_receipt

logger = logging.getLogger(__name__)
router = APIRouter()

# Maximum file size accepted (5 MB)
_MAX_FILE_BYTES = 5 * 1024 * 1024


@router.post("/receipt", status_code=status.HTTP_202_ACCEPTED)
@limiter.limit("20/minute")
async def upload_receipt(
    request: Request,
    file: UploadFile = File(...),
    plan: CurrentPlan = Depends(get_current_plan),
) -> dict:
    """Upload a transaction receipt image or PDF for background import.

    Supported formats: JPEG, PNG, WebP, PDF (max 5 MB).
    Returns ``{"status": "accepted"}`` immediately.
    """
    content = await file.read()
    if not content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )
    if len(content) > _MAX_FILE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="File must be smaller than 5 MB.",
        )

    if detect_mime(content) is None:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Unsupported file type. Accepted: JPEG, PNG, WebP, PDF.",
        )

    try:
        enqueue_receipt(content, plan.user_id, plan.id)
    except Exception:
        logger.exception("uploads.receipt: failed to enqueue process_receipt")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to enqueue receipt processing.",
        )

    return {"status": "accepted"}


@router.post("/statement", status_code=status.HTTP_202_ACCEPTED)
@limiter.limit("5/minute")
async def upload_statement(
    request: Request,
    file: UploadFile = File(...),
    account_id: str | None = Form(None),
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> dict:
    """Upload a bank statement PDF (max 5 MB) for background import.

    With *account_id* the statement must be that account's. Without it, the
    account is found from the number the statement prints.

    Returns ``{"status": "accepted"}`` immediately; the account's
    ``statement_reading`` is true until it's done, and an Update says how it
    went.
    """
    content = await file.read()
    if not content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )
    if len(content) > _MAX_FILE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="File must be smaller than 5 MB.",
        )
    if content[:4] != b"%PDF":
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Choose the PDF your bank sent. Other files can't be read.",
        )

    accounts = db.query(BankAccount).filter(BankAccount.plan_id == plan.id).all()
    chosen = None
    if account_id is not None:
        chosen = next((a for a in accounts if a.id == account_id), None)
        if chosen is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found")
        accounts = [chosen]

    opened = open_statement(content, accounts)
    if opened is None:
        number = account_number(chosen) if chosen else None
        whose = f" for the account ending {number[-4:]}" if number else ""
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=(
                f"MoniMata couldn't open this file. Use the statement PDF your bank sent{whose}."
            ),
        )
    account = next(
        (
            a
            for a in accounts
            if a.bank_slug == opened.bank_slug and account_number(a) == opened.account_number
        ),
        None,
    )
    if account is None:
        other = opened.account_number[-4:]
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT if chosen else status.HTTP_404_NOT_FOUND,
            detail=f"This statement is for ••{other}, not this account."
            if chosen
            else f"This statement is for ••{other}. Add that account first.",
        )
    if account.closed_at is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This account is closed. Reopen it to add a statement.",
        )

    try:
        start_reading(db, content, file.filename or "statement.pdf", opened, account, plan.user_id)
    except Exception:
        logger.exception("uploads.statement: failed to queue the statement")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Something went wrong on our side. Try again.",
        )
    return {"status": "accepted"}
