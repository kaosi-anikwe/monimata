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

"""Accounts: the savings, current and cash accounts of a Plan (7j).

Endpoints
─────────
  GET    /accounts/supported-banks           Banks MoniMata reads alerts from
  GET    /accounts/gmail-filter              Gmail filter XML for forwarding
  GET    /banks/{slug}/logo                  A supported bank's logo
  GET    /plans/{id}/accounts                Every account, closed ones too
  POST   /plans/{id}/accounts                Add an account
  PATCH  /plans/{id}/accounts/{id}           Edit an account
  POST   /plans/{id}/accounts/{id}/reconcile Agree the balance with the bank
  POST   /plans/{id}/accounts/{id}/close     Close, moving what's left
  POST   /plans/{id}/accounts/{id}/reopen    Reopen a closed account
  DELETE /plans/{id}/accounts/{id}           Delete an account added by mistake
"""

from __future__ import annotations

import hashlib
import logging
import uuid
import xml.etree.ElementTree as ET
from datetime import UTC, datetime, timedelta
from functools import cache
from pathlib import Path
from typing import Literal, cast

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import FileResponse, Response
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.config import settings
from app.core.database import get_db
from app.core.deps import CurrentPlan, CurrentUser, get_current_plan, require_access
from app.core.security import encrypt_pii
from app.models.bank_account import BankAccount
from app.models.bank_request import BankRequest
from app.models.held_alert import HeldAlert
from app.models.plan import PlanMember
from app.models.transaction import Transaction, TransactionSource
from app.models.user import User
from app.schemas.accounts import (
    AccountCreate,
    AccountResponse,
    AccountUpdate,
    AlertStatusResponse,
    CloseRequest,
    ReconcileRequest,
    ReconcileResponse,
    SupportedBankResponse,
)
from app.services.categorization import clean_narration
from app.services.held_alerts import (
    account_number,
    alert_status,
    held_for_account,
    held_for_new_account,
    release,
)
from app.services.ingestion import get_bank, list_supported_banks
from app.services.ingestion.registry import BankInfo
from app.services.plans import member_plan_ids
from app.ws_manager import notify_plan

logger = logging.getLogger(__name__)
router = APIRouter()  # plan-scoped: /plans/{plan_id}/accounts
# Per user, not per plan: the bank list and the user's forwarding filter.
user_router = APIRouter()  # /accounts
# Public: bank logos load as plain images, without the user's token.
banks_router = APIRouter()  # /banks

_BANKS_DIR = Path(__file__).resolve().parent.parent / "services" / "ingestion" / "banks"
_LOGO_FILES = ("logo.svg", "logo.png")
_LOGO_TYPES = {".svg": "image/svg+xml", ".png": "image/png"}


# ── Bank logos ───────────────────────────────────────────────────────────────


@cache
def _logo(slug: str) -> tuple[Path, str] | None:
    """A bank's logo file and a short hash of it, or None without one.

    The logo sits in the bank's own folder beside its parsers, so adding a
    bank stays one folder. The hash goes in the URL: a changed logo
    gets a new address, so phones can cache each one for good.
    """
    folder = _BANKS_DIR / slug
    for name in _LOGO_FILES:
        path = folder / name
        if path.is_file():
            return path, hashlib.sha256(path.read_bytes()).hexdigest()[:12]
    return None


def logo_url(slug: str | None) -> str | None:
    """The logo's path on the API, relative to its base URL."""
    found = _logo(slug) if slug else None
    return f"/banks/{slug}/logo?v={found[1]}" if found else None


@banks_router.get("/{slug}/logo", response_class=FileResponse)
def bank_logo(slug: str) -> FileResponse:
    if get_bank(slug) is None or (found := _logo(slug)) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No logo")
    path = found[0]
    return FileResponse(
        path,
        media_type=_LOGO_TYPES[path.suffix],
        headers={"Cache-Control": "public, max-age=31536000, immutable"},
    )


# ── GET /accounts/supported-banks ───────────────────────────────────────────


@user_router.get("/supported-banks", response_model=list[SupportedBankResponse])
def supported_banks() -> list[SupportedBankResponse]:
    """Every bank MoniMata reads alerts from: the Add account list.

    Open endpoint, used before an account exists.
    """
    return [
        SupportedBankResponse(
            slug=bank.slug,
            name=bank.display_name,
            channels=cast(list[Literal["email", "statement", "receipt"]], sorted(bank.channels)),
            logo_url=logo_url(bank.slug),
        )
        for bank in list_supported_banks()
    ]


# ── GET /accounts/gmail-filter ──────────────────────────────────────────────


@user_router.get("/gmail-filter", response_class=Response)
def gmail_filter(
    bank_slugs: list[str] = Query(..., alias="bank_slugs"),
    current_user: CurrentUser = Depends(require_access),
) -> Response:
    """Generate a Gmail filter XML file that auto-forwards bank alert emails.

    Accepts one or more ``bank_slugs`` query parameters (e.g.
    ``?bank_slugs=gtbank&bank_slugs=access``).  Returns an XML file that the
    user can import into Gmail Settings → Filters to automatically forward
    matching bank alert emails to their MoniMata forwarding address.

    One filter rule is created per (bank, subject keyword) pair so that
    Gmail's literal ``subject`` matching works correctly with phrase
    containment (quoted keywords).
    """
    if not current_user.username:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Username is required to generate a forwarding filter.",
        )

    # Validate slugs and collect BankInfo objects
    banks: list[BankInfo] = []
    for slug in bank_slugs:
        bank = get_bank(slug)
        if bank is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Unsupported bank: {slug}",
            )
        if "email" not in bank.channels:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"{bank.display_name} does not support email alert ingestion.",
            )
        if not bank.email_domains:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"No email sender domains found for {bank.display_name}.",
            )
        banks.append(bank)

    forwarding_address = f"{current_user.username}@{settings.DOMAIN}"
    xml_bytes = _build_gmail_filter_xml(banks, forwarding_address)

    return Response(
        content=xml_bytes,
        media_type="application/xml",
        headers={
            "Content-Disposition": "attachment; filename=monimata-gmail-filter.xml",
        },
    )


# ── Plan-scoped accounts ─────────────────────────────────────────────────────


def _balances(db: Session, account_ids: list[str]) -> dict[str, tuple[int, int]]:
    """Each account's transactions: (their total, how many)."""
    if not account_ids:
        return {}
    rows = (
        db.query(Transaction.account_id, func.sum(Transaction.amount), func.count())
        .filter(Transaction.account_id.in_(account_ids))
        .group_by(Transaction.account_id)
        .all()
    )
    return {str(a): (int(total or 0), int(count)) for a, total, count in rows}


def _bank_check(db: Session, account: BankAccount) -> tuple[int | None, datetime | None, int]:
    """The bank's last stated balance, when, and MoniMata's gap from it then.

    An alert states the balance after its own transaction, so it's compared
    with the starting balance plus every transaction up to and including that
    one.
    """
    last = (
        db.query(Transaction)
        .filter(Transaction.account_id == account.id, Transaction.balance_after.isnot(None))
        .order_by(Transaction.date.desc(), Transaction.created_at.desc())
        .first()
    )
    if last is None or last.balance_after is None:
        return None, None, 0
    ours = account.starting_balance + int(
        db.query(func.coalesce(func.sum(Transaction.amount), 0))
        .filter(
            Transaction.account_id == account.id,
            or_(
                Transaction.date < last.date,
                (Transaction.date == last.date) & (Transaction.created_at <= last.created_at),
            ),
        )
        .scalar()
    )
    return last.balance_after, last.date, last.balance_after - ours


def _response(db: Session, account: BankAccount, totals: tuple[int, int]) -> AccountResponse:
    number = account_number(account)
    last4 = number[-4:] if number else None
    bank_balance, bank_balance_at, difference = _bank_check(db, account)
    return AccountResponse(
        id=account.id,
        name=account.alias or account.account_name,
        account_type=cast(Literal["savings", "current", "cash"], account.account_type.lower()),
        institution=account.institution,
        bank_slug=account.bank_slug,
        logo_url=logo_url(account.bank_slug),
        account_number_last4=last4,
        currency=account.currency,
        balance=account.starting_balance + totals[0],
        bank_balance=bank_balance,
        bank_balance_at=bank_balance_at,
        bank_difference=difference,
        start_date=account.start_date,
        note=account.note,
        reconciled_at=account.reconciled_at,
        closed_at=account.closed_at,
        exclude_from_net_worth=account.exclude_from_net_worth,
        transaction_count=totals[1],
        created_at=account.created_at,
        alerts=_alerts(db, account),
    )


def _alerts(db: Session, account: BankAccount) -> AlertStatusResponse | None:
    bank = get_bank(account.bank_slug) if account.bank_slug else None
    if bank is None or "email" not in bank.channels:
        return None
    started = (
        db.query(func.max(User.forwarding_requested_at))
        .join(PlanMember, PlanMember.user_id == User.id)
        .filter(PlanMember.plan_id == account.plan_id)
        .scalar()
    )
    found = alert_status(db, account, started)
    return AlertStatusResponse(
        state=found.state, last_alert_at=found.last_alert_at, quiet_days=found.quiet_days
    )


def _one(db: Session, account: BankAccount) -> AccountResponse:
    return _response(db, account, _balances(db, [account.id]).get(account.id, (0, 0)))


def _get_or_404(db: Session, account_id: str, plan_id: str) -> BankAccount:
    account = (
        db.query(BankAccount)
        .filter(BankAccount.id == account_id, BankAccount.plan_id == plan_id)
        .first()
    )
    if account is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found")
    return account


def _balance(db: Session, account: BankAccount) -> int:
    return account.starting_balance + _balances(db, [account.id]).get(account.id, (0, 0))[0]


def _record(
    db: Session,
    plan: CurrentPlan,
    account: BankAccount,
    amount: int,
    narration: str,
    source: TransactionSource,
    transfer_id: str | None = None,
    date: datetime | None = None,
) -> Transaction:
    """A transaction MoniMata writes itself: no category, so it counts in
    Ready to Assign unless it's half of a Transfer."""
    tx = Transaction(
        plan_id=plan.id,
        created_by=plan.user_id,
        account_id=account.id,
        date=date or clock.now(),
        amount=amount,
        narration=narration,
        cleaned_narration=clean_narration(narration),
        type="credit" if amount > 0 else "debit",
        category_id=None,
        source=source,
        transfer_id=transfer_id,
    )
    db.add(tx)
    return tx


def _held_elsewhere(db: Session, user_id: str, number: str) -> BankAccount | None:
    """An account with this number in any plan the user belongs to."""
    for candidate in (
        db.query(BankAccount)
        .filter(
            BankAccount.plan_id.in_(member_plan_ids(user_id)),
            BankAccount.account_number.isnot(None),
        )
        .all()
    ):
        if account_number(candidate) == number:
            return candidate
    return None


def _count_request(db: Session, name: str) -> None:
    """Count a bank someone tracks that MoniMata can't read yet."""
    key = " ".join(name.lower().split())
    row = db.get(BankRequest, key)
    if row is None:
        db.add(BankRequest(key=key, name=name.strip(), count=1))
    else:
        row.count += 1
        row.last_requested_at = datetime.now(UTC)


@router.get("", response_model=list[AccountResponse])
def list_accounts(
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> list[AccountResponse]:
    """Every account in the Plan, closed ones too, oldest first."""
    accounts = (
        db.query(BankAccount)
        .filter(BankAccount.plan_id == plan.id)
        .order_by(BankAccount.created_at)
        .all()
    )
    totals = _balances(db, [a.id for a in accounts])
    return [_response(db, a, totals.get(a.id, (0, 0))) for a in accounts]


@router.post("", response_model=AccountResponse, status_code=status.HTTP_201_CREATED)
def create_account(
    payload: AccountCreate,
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> AccountResponse:
    """Add an account; its balance becomes its starting balance.

    The starting balance is recorded as a transaction on the Start Date, so
    it reaches Ready to Assign like any income.
    """
    if payload.currency.upper() != plan.currency:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=(
                f"This plan is in {plan.currency}. "
                f"Open a plan in {payload.currency.upper()} for this account."
            ),
        )
    bank: BankInfo | None = None
    if payload.account_type == "cash":
        if payload.bank_slug or payload.account_number or payload.institution:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="A cash account has no bank.",
            )
        institution = "Cash"
    elif payload.bank_slug:
        bank = get_bank(payload.bank_slug)
        if bank is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="MoniMata doesn't read that bank's alerts.",
            )
        if payload.account_number is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Add the 10-digit account number, so its alerts find it.",
            )
        held = _held_elsewhere(db, plan.user_id, payload.account_number)
        if held is not None:
            where = "this plan" if held.plan_id == plan.id else "another of your plans"
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"That account is already in {where}.",
            )
        institution = bank.display_name
    else:
        if not payload.institution or not payload.institution.strip():
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Name the bank, or choose one from the list.",
            )
        if payload.account_number is not None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="An account you update yourself needs no account number.",
            )
        institution = payload.institution.strip()
        _count_request(db, institution)

    name = payload.name.strip()
    account = BankAccount(
        plan_id=plan.id,
        institution=institution,
        bank_slug=bank.slug if bank else None,
        account_name=name,
        alias=name,
        account_number=encrypt_pii(payload.account_number) if payload.account_number else None,
        account_type=payload.account_type.upper(),
        currency=plan.currency,
        balance=0,
        starting_balance=0,
        start_date=clock.today(),
        note=(payload.note or "").strip() or None,
    )
    db.add(account)
    db.flush()
    # Alerts that came before the account was added, waiting for it.
    waiting = held_for_new_account(db, plan.user_id, account) if bank else []
    start = _start_from(waiting) if payload.from_alerts else None
    if start is not None:
        first, before = start
        account.start_date = clock.local_date(first.date)
        if before != 0:
            _record(
                db,
                plan,
                account,
                before,
                "Starting balance",
                TransactionSource.manual,
                date=first.date - timedelta(seconds=1),
            )
    elif payload.balance != 0:
        _record(db, plan, account, payload.balance, "Starting balance", TransactionSource.manual)
    db.commit()
    db.refresh(account)
    if waiting:
        release(db, waiting, account, plan.user_id)
    notify_plan(db, plan.id, ["accounts", "transactions", "budget"])
    return _one(db, account)


def _start_from(held: list[HeldAlert]) -> tuple[HeldAlert, int] | None:
    """The earliest held alert that states a balance, and the balance before it."""
    for alert in sorted(held, key=lambda a: a.date):
        if alert.balance_after is not None:
            signed = -alert.amount if alert.type == "debit" else alert.amount
            return alert, alert.balance_after - signed
    return None


@router.patch("/{account_id}", response_model=AccountResponse)
def update_account(
    account_id: str,
    payload: AccountUpdate,
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> AccountResponse:
    account = _get_or_404(db, account_id, plan.id)
    if payload.name is not None:
        account.alias = payload.name.strip()
        account.account_name = account.alias
    if payload.account_type is not None:
        is_cash = account.account_type == "CASH"
        if (payload.account_type == "cash") != is_cash:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="A bank account can be savings or current; cash stays cash.",
            )
        account.account_type = payload.account_type.upper()
    if "note" in payload.model_fields_set:
        account.note = (payload.note or "").strip() or None
    if payload.exclude_from_net_worth is not None:
        account.exclude_from_net_worth = payload.exclude_from_net_worth
    db.commit()
    db.refresh(account)
    notify_plan(db, plan.id, ["accounts"])
    return _one(db, account)


@router.post("/{account_id}/reconcile", response_model=ReconcileResponse)
def reconcile_account(
    account_id: str,
    payload: ReconcileRequest,
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> ReconcileResponse:
    """Agree the balance with the bank's.

    A difference is recorded as an adjustment without a category, so it
    moves Ready to Assign.
    """
    account = _get_or_404(db, account_id, plan.id)
    delta = payload.balance - _balance(db, account)
    tx = None
    if delta != 0:
        tx = _record(
            db, plan, account, delta, "Reconciliation adjustment", TransactionSource.system
        )
    account.reconciled_at = clock.now()
    db.commit()
    notify_plan(db, plan.id, ["accounts", "transactions", "budget"])
    return ReconcileResponse(delta=delta, transaction_id=str(tx.id) if tx else None)


@router.post("/{account_id}/close", response_model=AccountResponse)
def close_account(
    account_id: str,
    payload: CloseRequest,
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> AccountResponse:
    """Close an account, keeping its transactions.

    What's left moves to another account as a Transfer, or is
    recorded as an adjustment that leaves Ready to Assign.
    """
    account = _get_or_404(db, account_id, plan.id)
    if account.closed_at is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Already closed.")
    left = _balance(db, account)
    if left != 0:
        if payload.to_account_id:
            target = _get_or_404(db, payload.to_account_id, plan.id)
            if target.id == account.id or target.closed_at is not None:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                    detail="Choose another open account.",
                )
            transfer_id = str(uuid.uuid4())
            name, other = account.alias or account.account_name, target.alias or target.account_name
            _record(
                db,
                plan,
                account,
                -left,
                f"Transfer to {other}",
                TransactionSource.manual,
                transfer_id,
            )
            _record(
                db,
                plan,
                target,
                left,
                f"Transfer from {name}",
                TransactionSource.manual,
                transfer_id,
            )
        elif payload.adjust:
            _record(db, plan, account, -left, "Closing adjustment", TransactionSource.system)
        else:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Move what's left to another account, or record it as an adjustment.",
            )
    account.closed_at = clock.now()
    db.commit()
    db.refresh(account)
    notify_plan(db, plan.id, ["accounts", "transactions", "budget"])
    return _one(db, account)


@router.post("/{account_id}/reopen", response_model=AccountResponse)
def reopen_account(
    account_id: str,
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> AccountResponse:
    account = _get_or_404(db, account_id, plan.id)
    account.closed_at = None
    db.commit()
    db.refresh(account)
    # Alerts that came while it was closed.
    held = held_for_account(db, plan.user_id, account.id)
    if held:
        release(db, held, account, plan.user_id)
    notify_plan(db, plan.id, ["accounts"])
    return _one(db, account)


@router.delete("/{account_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_account(
    account_id: str,
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> None:
    """Delete an account added by mistake, with its transactions.

    The other half of each of its Transfers goes too, so no lone half is
    left looking like money that came from nowhere.
    """
    account = _get_or_404(db, account_id, plan.id)
    transfer_ids = select(Transaction.transfer_id).where(
        Transaction.account_id == account.id, Transaction.transfer_id.isnot(None)
    )
    for tx in db.query(Transaction).filter(
        Transaction.plan_id == plan.id,
        Transaction.account_id != account.id,
        Transaction.transfer_id.in_(transfer_ids),
    ):
        db.delete(tx)
    db.delete(account)
    db.commit()
    notify_plan(db, plan.id, ["accounts", "transactions", "budget"])


# ── Gmail filter helpers ─────────────────────────────────────────────────────


_ATOM_NS = "http://www.w3.org/2005/Atom"
_APPS_NS = "http://schemas.google.com/apps/2006"

ET.register_namespace("", _ATOM_NS)
ET.register_namespace("apps", _APPS_NS)


def _build_gmail_filter_xml(
    banks: list[BankInfo],
    forwarding_address: str,
) -> bytes:
    """Build a Gmail-importable Atom XML filter file.

    Creates one ``<entry>`` per (bank, subject keyword) pair.  Each entry
    uses the ``subject`` property with a **quoted phrase** for containment
    matching — Gmail treats ``"Transfer Successful"`` as "subject contains
    this exact phrase".  Separate entries avoid the ``OR`` limitation in
    Gmail's ``subject`` property.
    """
    feed = ET.Element(f"{{{_ATOM_NS}}}feed")
    title = ET.SubElement(feed, f"{{{_ATOM_NS}}}title")
    title.text = "MoniMata Bank Alert Filters"

    for bank in banks:
        from_value = " OR ".join(sorted(bank.email_domains))

        for keyword in sorted(bank.email_subject_keywords):
            entry = ET.SubElement(feed, f"{{{_ATOM_NS}}}entry")

            category = ET.SubElement(entry, f"{{{_ATOM_NS}}}category")
            category.set("term", "filter")

            entry_title = ET.SubElement(entry, f"{{{_ATOM_NS}}}title")
            entry_title.text = "Mail Filter"

            ET.SubElement(entry, f"{{{_ATOM_NS}}}content")

            ET.SubElement(entry, f"{{{_APPS_NS}}}property", name="from", value=from_value)
            ET.SubElement(entry, f"{{{_APPS_NS}}}property", name="subject", value=f'"{keyword}"')
            ET.SubElement(
                entry, f"{{{_APPS_NS}}}property", name="forwardTo", value=forwarding_address
            )
            ET.SubElement(entry, f"{{{_APPS_NS}}}property", name="shouldNeverSpam", value="true")

    tree = ET.ElementTree(feed)
    ET.indent(tree, space="  ")

    xml_bytes = ET.tostring(feed, encoding="unicode").encode("utf-8")
    return b'<?xml version="1.0" encoding="UTF-8"?>\n' + xml_bytes
