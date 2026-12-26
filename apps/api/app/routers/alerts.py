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

"""Bank alerts (7k): the Forwarding Address and alerts MoniMata can't place.

Routes:
  GET    /alerts/forwarding     The address to forward to, and whether Gmail asked
  GET    /alerts/held           Held alerts, one row per reason and account
  POST   /alerts/held/assign    Put an ambiguous group on the account the user picks
  DELETE /alerts/held           Forget a group (``?key=``)
"""

from __future__ import annotations

from collections import defaultdict

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.deps import CurrentUser, require_access
from app.models.bank_account import BankAccount
from app.models.held_alert import HeldAlert
from app.models.user import User
from app.routers.accounts import logo_url
from app.schemas.alerts import (
    AssignHeldRequest,
    AssignHeldResponse,
    ForwardingResponse,
    HeldAccountChoice,
    HeldGroupResponse,
)
from app.services.held_alerts import group_key, release
from app.services.ingestion.registry import get_bank
from app.services.plans import running_plan_ids

router = APIRouter()


@router.get("/forwarding", response_model=ForwardingResponse)
def forwarding(
    current_user: CurrentUser = Depends(require_access),
    db: Session = Depends(get_db),
) -> ForwardingResponse:
    if not current_user.username:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Pick a username first: your forwarding address is made from it.",
        )
    user = db.get(User, current_user.id)
    return ForwardingResponse(
        address=f"{current_user.username}@{settings.DOMAIN}",
        requested_at=user.forwarding_requested_at if user else None,
    )


def _groups(db: Session, user_id: str) -> dict[str, list[HeldAlert]]:
    groups: dict[str, list[HeldAlert]] = defaultdict(list)
    for alert in (
        db.query(HeldAlert).filter(HeldAlert.user_id == user_id).order_by(HeldAlert.date).all()
    ):
        groups[group_key(alert)].append(alert)
    return groups


@router.get("/held", response_model=list[HeldGroupResponse])
def held_alerts(
    current_user: CurrentUser = Depends(require_access),
    db: Session = Depends(get_db),
) -> list[HeldGroupResponse]:
    plans = {row[0] for row in db.execute(running_plan_ids(current_user.id)).all()}
    out: list[HeldGroupResponse] = []
    for key, alerts in _groups(db, current_user.id).items():
        first = alerts[0]
        bank = get_bank(first.bank_slug)
        ids = {i for a in alerts for i in a.account_ids}
        choices = [
            HeldAccountChoice(id=a.id, name=a.alias or a.institution, plan_id=a.plan_id)
            for a in db.query(BankAccount).filter(BankAccount.id.in_(ids)).all()
            if a.plan_id in plans
        ]
        start = next((a for a in alerts if a.balance_after is not None), None)
        out.append(
            HeldGroupResponse(
                key=key,
                reason=first.reason,  # type: ignore[arg-type]
                bank_slug=first.bank_slug,
                bank_name=bank.display_name if bank else first.bank_slug,
                logo_url=logo_url(first.bank_slug),
                account_last4=first.account_last4,
                accounts=choices,
                count=len(alerts),
                first_at=alerts[0].date,
                last_at=alerts[-1].date,
                start_balance=(
                    start.balance_after - (-start.amount if start.type == "debit" else start.amount)
                    if start and start.balance_after is not None
                    else None
                ),
                start_date=start.date if start else None,
            )
        )
    return sorted(out, key=lambda g: g.last_at, reverse=True)


@router.post("/held/assign", response_model=AssignHeldResponse)
def assign_held(
    payload: AssignHeldRequest,
    current_user: CurrentUser = Depends(require_access),
    db: Session = Depends(get_db),
) -> AssignHeldResponse:
    alerts = _groups(db, current_user.id).get(payload.key)
    if not alerts:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Nothing held there")
    if alerts[0].reason != "ambiguous":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Add or reopen the account to bring these in.",
        )
    if not any(payload.account_id in a.account_ids for a in alerts):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Pick one of the accounts these could be.",
        )
    account = db.get(BankAccount, payload.account_id)
    plans = {row[0] for row in db.execute(running_plan_ids(current_user.id)).all()}
    if account is None or account.plan_id not in plans:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found")
    return AssignHeldResponse(added=release(db, alerts, account, current_user.id))


@router.delete("/held", status_code=status.HTTP_204_NO_CONTENT)
def forget_held(
    key: str = Query(...),
    current_user: CurrentUser = Depends(require_access),
    db: Session = Depends(get_db),
) -> None:
    for alert in _groups(db, current_user.id).get(key, []):
        db.delete(alert)
    db.commit()
