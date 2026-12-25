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
Uploads router: files the user gives MoniMata to read transactions from.

Endpoints
─────────
  POST /uploads/receipt     Read a receipt (image or PDF) while the user waits.
  POST /uploads/statement   Import a bank statement PDF in the background.

Outside a plan, for files shared to MoniMata from other apps:

  POST /shared-files/pass   What lets the phone send one without the app open.
  POST /shared-files        One file, read in the background.

The type of a file comes from its first bytes, never from what the client says.
"""

from __future__ import annotations

import base64
import logging
from typing import cast
from uuid import UUID

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    Header,
    HTTPException,
    Request,
    Response,
    UploadFile,
    status,
)
from fastapi.concurrency import run_in_threadpool
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import CurrentPlan, CurrentUser, get_current_plan, get_current_user
from app.core.limiter import limiter
from app.models.bank_account import BankAccount
from app.models.transaction import Transaction
from app.schemas.errors import ErrorDetail
from app.schemas.uploads import (
    ReceiptDraft,
    ReceiptReadResponse,
    StatementAccepted,
    UploadPassResponse,
)
from app.services import receipts
from app.services.held_alerts import account_number
from app.services.ingestion import read_receipt
from app.services.passes import UploadPass
from app.services.statements import open_statement, start_reading
from app.services.upload import detect_mime
from app.ws_manager import notify_plan

logger = logging.getLogger(__name__)
router = APIRouter()
shared_router = APIRouter()

# Maximum file size accepted (5 MB)
_MAX_FILE_BYTES = 5 * 1024 * 1024


def _content(file: UploadFile) -> bytes:
    content = file.file.read(_MAX_FILE_BYTES + 1)
    if not content:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "This file is empty.")
    if len(content) > _MAX_FILE_BYTES:
        raise HTTPException(status.HTTP_413_CONTENT_TOO_LARGE, "Choose a file smaller than 5 MB.")
    return content


@router.post("/receipt", response_model=ReceiptReadResponse)
@limiter.limit("20/minute")
def upload_receipt(
    request: Request,
    file: UploadFile = File(...),
    transaction_id: UUID | None = Form(None),
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> ReceiptReadResponse:
    """Read a receipt: a JPEG, PNG, WebP or PDF, max 5 MB.

    Nothing is added. Returns the transaction it's of when the plan already has
    it, or else what it says, for the user to check and save. With
    *transaction_id* it's read for that transaction, so always the latter.
    """
    content = _content(file)
    if detect_mime(content) is None:
        raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, "Choose an image or a PDF.")

    editing = None
    if transaction_id is not None:
        editing = (
            db.query(Transaction)
            .join(BankAccount, Transaction.account_id == BankAccount.id)
            .filter(Transaction.id == str(transaction_id), BankAccount.plan_id == plan.id)
            .first()
        )
        if editing is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Transaction not found")

    receipt = read_receipt(content)
    if receipt is None:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "MoniMata couldn't read this receipt. Fill it in by hand.",
        )
    try:
        read = receipts.place(
            db, [plan.id], receipt, account_id=editing.account_id if editing else None
        )
    except receipts.ReceiptError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(exc)) from None

    if editing is None:
        known = receipts.already_here(db, read)
        if known is not None:
            receipts.settle(known, read)
            if db.is_modified(known):
                db.commit()
                notify_plan(db, plan.id, ["transactions", "budget", "accounts"])
            return ReceiptReadResponse(transaction_id=known.id)
    return ReceiptReadResponse(
        draft=ReceiptDraft(
            account_id=read.account.id,
            to_account_id=read.to_account.id if read.to_account else None,
            type=read.type,
            amount=abs(read.amount),
            date=receipt.when,
            narration=read.narration,
            reference=read.reference,
        )
    )


@router.post("/statement", response_model=StatementAccepted, status_code=status.HTTP_202_ACCEPTED)
@limiter.limit("5/minute")
async def upload_statement(
    request: Request,
    file: UploadFile = File(...),
    account_id: str | None = Form(None),
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> StatementAccepted:
    """Upload a bank statement PDF (max 5 MB) for background import.

    With *account_id* the statement must be that account's. Without it, the
    account is found from the number the statement prints.

    Returns whose it is immediately; the account's ``statement_reading`` is
    true until it's done, and an Update says how it went.
    """
    content = await file.read()
    if not content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )
    if len(content) > _MAX_FILE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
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
        start_reading(
            db,
            content,
            file.filename or "statement.pdf",
            opened,
            account,
            plan.user_id,
            asked=True,
        )
    except Exception:
        logger.exception("uploads.statement: failed to queue the statement")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Something went wrong on our side. Try again.",
        )
    return StatementAccepted(account_id=str(account.id))


# ── From other apps ───────────────────────────────────────────────────────────


@shared_router.post("/pass", response_model=UploadPassResponse)
@limiter.limit("20/minute")
def new_upload_pass(
    request: Request, current_user: CurrentUser = Depends(get_current_user)
) -> UploadPassResponse:
    """A pass for the phone to keep, so a file can be shared to MoniMata with the
    app closed."""
    upload_pass = UploadPass(user_id=current_user.id)
    return UploadPassResponse(upload_pass=upload_pass.seal(), until=upload_pass.until())


@shared_router.post(
    "",
    status_code=status.HTTP_202_ACCEPTED,
    response_class=Response,
    responses={
        status.HTTP_401_UNAUTHORIZED: {"model": ErrorDetail},
        status.HTTP_413_CONTENT_TOO_LARGE: {"model": ErrorDetail},
    },
    openapi_extra={
        "requestBody": {
            "required": True,
            "content": {"application/octet-stream": {"schema": {"type": "string"}}},
        }
    },
)
@limiter.limit("60/minute")
async def share_file(request: Request, x_upload_pass: str = Header()) -> None:
    """A receipt or statement shared from another app: the request's body is the
    file. The phone's own code sends it, with an upload pass in place of a
    sign-in. A push says what came of it."""
    from app.worker.celery_app import CeleryTask
    from app.worker.tasks import read_shared_file

    allowed = UploadPass.read(x_upload_pass)
    if allowed is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Open MoniMata, then share it again.")
    content = bytearray()
    async for chunk in request.stream():
        content += chunk
        if len(content) > _MAX_FILE_BYTES:
            raise HTTPException(
                status.HTTP_413_CONTENT_TOO_LARGE, "Choose a file smaller than 5 MB."
            )
    if not content:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "This file is empty.")
    await run_in_threadpool(
        cast(CeleryTask, read_shared_file).delay,
        base64.b64encode(content).decode(),
        allowed.user_id,
    )
