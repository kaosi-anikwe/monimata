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
Nudges router: the user's Nudges and updates, their settings, and
the phones that receive them.

Endpoints:
  GET    /nudges                   — one kind, newest first, by cursor
  GET    /nudges/unread            — unread nudges and updates
  POST   /nudges/mark-all-read     — mark one kind, or all, as opened
  GET    /nudges/settings          — nudge settings
  PATCH  /nudges/settings          — change them
  GET    /nudges/insights          — the user's nudge summary
  GET    /nudges/{id}              — one nudge
  POST   /nudges/{id}/open         — mark opened
  POST   /nudges/{id}/dismiss      — dismiss (leaves the list)
  DELETE /nudges/{id}              — delete
  PUT    /devices                  — register this phone for push
  DELETE /devices/{token}          — forget this phone (signing out)
"""

from __future__ import annotations

import logging
import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import and_, or_
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import CurrentUser, get_current_user
from app.models.category import Category
from app.models.nudge import Nudge
from app.models.push_device import PushDevice
from app.models.user import DAILY_NUDGES, User
from app.schemas.nudge_metrics import UserNudgeInsightRule, UserNudgeInsights
from app.schemas.nudges import (
    NudgeKind,
    NudgeListResponse,
    NudgeResponse,
    NudgeSettingsResponse,
    NudgeSettingsUpdate,
    RegisterDeviceRequest,
    UnreadCounts,
)

router = APIRouter()
devices_router = APIRouter()
logger = logging.getLogger(__name__)


def _of_kind(kind: NudgeKind):  # noqa: ANN202 — a SQLAlchemy clause
    return (
        Nudge.trigger_type == "nudge" if kind is NudgeKind.nudge else Nudge.trigger_type != "nudge"
    )


def _cursor(nudge: Nudge) -> str:
    return f"{nudge.created_at.isoformat()}_{nudge.id}"


def _after_cursor(cursor: str):  # noqa: ANN202 — a SQLAlchemy clause
    try:
        stamp, nudge_id = cursor.rsplit("_", 1)
        created_at = datetime.fromisoformat(stamp)
    except ValueError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Invalid cursor") from exc
    return or_(
        Nudge.created_at < created_at,
        and_(Nudge.created_at == created_at, Nudge.id < nudge_id),
    )


# ── List ─────────────────────────────────────────────────────────────────────


@router.get("", response_model=NudgeListResponse, summary="List nudges or updates")
def list_nudges(
    kind: NudgeKind = Query(NudgeKind.nudge),
    cursor: str | None = Query(None, description="next_cursor from the previous page"),
    limit: int = Query(30, ge=1, le=100),
    unread: bool = Query(False, description="Only those not opened yet"),
    category_id: uuid.UUID | None = Query(None, description="Only those about this category"),
    transaction_id: uuid.UUID | None = Query(None, description="Only those about this transaction"),
    plan_id: uuid.UUID | None = Query(
        None, description="Only those about a category of this plan (Spotlight)"
    ),
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(get_current_user),
) -> NudgeListResponse:
    """The user's nudges or updates, newest first. Dismissed ones are left out
    . A nudge kept for after quiet hours is listed at once: quiet hours
     hold back only the push."""
    q = db.query(Nudge).filter(
        Nudge.user_id == current_user.id,
        Nudge.is_dismissed.is_(False),
        _of_kind(kind),
    )
    if unread:
        q = q.filter(Nudge.is_opened.is_(False))
    if category_id is not None:
        q = q.filter(Nudge.category_id == str(category_id))
    if transaction_id is not None:
        q = q.filter(Nudge.context["transaction_id"].astext == str(transaction_id))
    if plan_id is not None:
        q = q.join(Category, Category.id == Nudge.category_id).filter(
            Category.plan_id == str(plan_id)
        )
    if cursor:
        q = q.filter(_after_cursor(cursor))
    rows = q.order_by(Nudge.created_at.desc(), Nudge.id.desc()).limit(limit + 1).all()
    page = rows[:limit]
    return NudgeListResponse(
        nudges=[NudgeResponse.model_validate(n) for n in page],
        next_cursor=_cursor(page[-1]) if len(rows) > limit else None,
    )


@router.get("/unread", response_model=UnreadCounts, summary="Unread nudges and updates")
def unread(
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(get_current_user),
) -> UnreadCounts:
    base = db.query(Nudge).filter(
        Nudge.user_id == current_user.id,
        Nudge.is_opened.is_(False),
        Nudge.is_dismissed.is_(False),
    )
    return UnreadCounts(
        nudges=base.filter(_of_kind(NudgeKind.nudge)).count(),
        updates=base.filter(_of_kind(NudgeKind.update)).count(),
    )


@router.post(
    "/mark-all-read",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Mark nudges as opened",
)
def mark_all_read(
    kind: NudgeKind | None = Query(None, description="Only this kind; both when left out"),
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(get_current_user),
) -> None:
    q = db.query(Nudge).filter(Nudge.user_id == current_user.id, Nudge.is_opened.is_(False))
    if kind is not None:
        q = q.filter(_of_kind(kind))
    # A row still waiting for quiet hours to end keeps waiting: reading it in
    # the app doesn't push it. Opening one on its own does (see open_nudge).
    q.update({"is_opened": True}, synchronize_session=False)
    db.commit()


# ── Settings ─────────────────────────────────────────────────────────────────
# Registered before /{nudge_id} so "settings" isn't taken for an id.


def _settings(ns: dict) -> NudgeSettingsResponse:
    language = ns.get("language", "pidgin")
    return NudgeSettingsResponse(
        enabled=ns.get("enabled", True),
        updates_push=ns.get("updates_push", True),
        transactions_push=ns.get("transactions_push", True),
        quiet_hours_start=ns.get("quiet_hours_start", "23:00"),
        quiet_hours_end=ns.get("quiet_hours_end", "07:00"),
        fatigue_limit=int(ns.get("fatigue_limit", DAILY_NUDGES)),
        language=language if language in ("pidgin", "formal") else "pidgin",
    )


def _user(db: Session, user_id: str) -> User:
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user


@router.get("/settings", response_model=NudgeSettingsResponse, summary="Get nudge settings")
def get_settings(
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(get_current_user),
) -> NudgeSettingsResponse:
    return _settings(_user(db, current_user.id).nudge_settings or {})


@router.patch("/settings", response_model=NudgeSettingsResponse, summary="Update nudge settings")
def update_settings(
    body: NudgeSettingsUpdate,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(get_current_user),
) -> NudgeSettingsResponse:
    user = _user(db, current_user.id)
    ns: dict = {**(user.nudge_settings or {}), **body.model_dump(exclude_none=True)}
    user.nudge_settings = ns
    db.commit()
    return _settings(ns)


# ── Insights ─────────────────────────────────────────────────────────────────


@router.get(
    "/insights",
    response_model=UserNudgeInsights,
    summary="Per-user nudge insights for weekly review",
)
def get_user_insights(
    days: int = Query(7, ge=1, le=30),
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(get_current_user),
) -> UserNudgeInsights:
    """The user's nudge trigger summary over the last *days* days."""
    from app.services.nudge_metrics import get_user_nudge_summary

    data = get_user_nudge_summary(db, current_user.id, days=days)
    return UserNudgeInsights(
        period_start=data["period_start"],
        period_end=data["period_end"],
        total_nudges=data["total_nudges"],
        total_suppressed=data["total_suppressed"],
        opened=data["opened"],
        dismissed=data["dismissed"],
        top_rules=[UserNudgeInsightRule(**r) for r in data["top_rules"]],
    )


# ── One nudge ────────────────────────────────────────────────────────────────


@router.get("/{nudge_id}", response_model=NudgeResponse, summary="Get a single nudge")
def get_nudge(
    nudge_id: str,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(get_current_user),
) -> NudgeResponse:
    return NudgeResponse.model_validate(_get_owned_nudge(db, nudge_id, current_user.id))


@router.post("/{nudge_id}/open", response_model=NudgeResponse, summary="Mark nudge as opened")
def open_nudge(
    nudge_id: str,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(get_current_user),
) -> NudgeResponse:
    nudge = _get_owned_nudge(db, nudge_id, current_user.id)
    nudge.is_opened = True
    # Seen in the app, so there's nothing left to push after quiet hours.
    if nudge.delivered_at is None:
        nudge.delivered_at = datetime.now(UTC)
    db.commit()
    db.refresh(nudge)
    return NudgeResponse.model_validate(nudge)


@router.post("/{nudge_id}/dismiss", response_model=NudgeResponse, summary="Dismiss a nudge")
def dismiss_nudge(
    nudge_id: str,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(get_current_user),
) -> NudgeResponse:
    nudge = _get_owned_nudge(db, nudge_id, current_user.id)
    nudge.is_dismissed = True
    nudge.is_opened = True
    if nudge.delivered_at is None:
        nudge.delivered_at = datetime.now(UTC)
    db.commit()
    db.refresh(nudge)
    return NudgeResponse.model_validate(nudge)


@router.delete("/{nudge_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Delete a nudge")
def delete_nudge(
    nudge_id: str,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(get_current_user),
) -> None:
    db.delete(_get_owned_nudge(db, nudge_id, current_user.id))
    db.commit()


def _get_owned_nudge(db: Session, nudge_id: str, user_id: str) -> Nudge:
    """Fetch a nudge by ID, verifying it belongs to the calling user."""
    nudge: Nudge | None = (
        db.query(Nudge).filter(Nudge.id == nudge_id, Nudge.user_id == user_id).first()
    )
    if nudge is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Nudge not found.")
    return nudge


# ── Devices ──────────────────────────────────────────────────────────────────
# Open without a subscription: a phone registers at sign-in, and must be able
# to leave at sign-out, whatever the user's access.


@devices_router.put("", status_code=status.HTTP_204_NO_CONTENT, summary="Register this phone")
def register_device(
    body: RegisterDeviceRequest,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(get_current_user),
) -> None:
    """Push the user's nudges, updates and transactions to this phone. A token
    that belonged to someone else (who signed out offline) moves to this user.
    The phone's time zone sets the user's clock for quiet hours. Sent again
    when the user hides or shows amounts on it."""
    if db.get(User, current_user.id) is None:
        # Deleted on another phone, while this one's token still works.
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid or expired token")
    device = db.get(PushDevice, body.token)
    if device is None:
        device = PushDevice(token=body.token)
        db.add(device)
    elif device.user_id != current_user.id:
        logger.info("push device moved to user=%s", current_user.id)
    device.user_id = current_user.id
    device.platform = body.platform
    device.time_zone = body.time_zone
    device.hide_amounts = body.hide_amounts
    device.last_seen_at = datetime.now(UTC)
    db.commit()


@devices_router.delete(
    "/{token}", status_code=status.HTTP_204_NO_CONTENT, summary="Forget this phone"
)
def unregister_device(
    token: str,
    db: Session = Depends(get_db),
    current_user: CurrentUser = Depends(get_current_user),
) -> None:
    """Stop pushing to this phone; the app calls it when the user signs out."""
    db.query(PushDevice).filter(
        PushDevice.token == token, PushDevice.user_id == current_user.id
    ).delete(synchronize_session=False)
    db.commit()
