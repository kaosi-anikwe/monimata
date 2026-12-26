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


"""MoniMata Together: sharing a plan, on its owner's one subscription.

An owner shares their plans with up to three people, however many plans each
of them is in. Everyone in a plan can do everything in it, except what only its
owner can: invite and remove people, hand it over, rename, start again, delete.
"""

from __future__ import annotations

import logging
import secrets
from collections.abc import Iterable
from datetime import UTC, datetime, timedelta
from typing import Literal

from sqlalchemy import select
from sqlalchemy.orm import Query, Session

from app.core.config import settings
from app.core.deps import has_own_access, plan_is_covered
from app.models.bank_account import BankAccount
from app.models.nudge import Nudge
from app.models.plan import Plan, PlanInvite, PlanMember, PlanRole
from app.models.subscription import Subscription
from app.models.transaction import Transaction
from app.models.user import User
from app.models.waiting_push import WaitingPush
from app.services.accounts import close
from app.services.held_alerts import account_number
from app.services.nudge_engine import send_plan_update
from app.services.plans import is_member, member_plan_ids

logger = logging.getLogger(__name__)

# Besides the owner.
MAX_PEOPLE = 3
INVITE_DAYS = 7
# A renewal can reach us a little after the time it's for.
LAPSE_MARGIN = timedelta(hours=1)

InviteState = Literal["open", "used", "expired", "paused"]
TakeOver = Literal["yes", "needs_subscription", "too_many_people"]


class CantShare(Exception):
    """Why it can't be done, in words for the user."""


class NoInvite(Exception):
    """No invite with that code, or it's for someone else."""


# ── Who's in what ─────────────────────────────────────────────────────────────


def owned_plan_ids(db: Session, user_id: str) -> set[str]:
    rows = db.query(PlanMember.plan_id).filter(
        PlanMember.user_id == user_id, PlanMember.role == PlanRole.owner
    )
    return {plan_id for (plan_id,) in rows}


def owner_of(db: Session, plan_id: str) -> User:
    return (
        db.query(User)
        .join(PlanMember, PlanMember.user_id == User.id)
        .filter(PlanMember.plan_id == plan_id, PlanMember.role == PlanRole.owner)
        .one()
    )


def member_ids(db: Session, plan_id: str) -> list[str]:
    rows = db.query(PlanMember.user_id).filter(PlanMember.plan_id == plan_id)
    return [user_id for (user_id,) in rows]


def pending_invites(db: Session, plan_ids: Iterable[str]) -> Query[PlanInvite]:
    return (
        db.query(PlanInvite)
        .filter(
            PlanInvite.plan_id.in_(list(plan_ids)),
            PlanInvite.accepted_by.is_(None),
            PlanInvite.expires_at > datetime.now(UTC),
        )
        .order_by(PlanInvite.created_at)
    )


def people(db: Session, owner_id: str, plan_ids: Iterable[str]) -> set[str]:
    """Everyone besides the owner who is in these plans, or was picked to be."""
    ids = list(plan_ids)
    found = {
        user_id for (user_id,) in db.query(PlanMember.user_id).filter(PlanMember.plan_id.in_(ids))
    }
    found |= {i.user_id for i in pending_invites(db, ids) if i.user_id is not None}
    return found - {owner_id}


def places_left(db: Session, owner_id: str, plan_ids: Iterable[str] | None = None) -> int:
    """How many more people the owner can invite. A link nobody has used yet
    holds a place. ``plan_ids`` stands in for the plans they own."""
    ids = owned_plan_ids(db, owner_id) if plan_ids is None else set(plan_ids)
    links = sum(1 for i in pending_invites(db, ids) if i.user_id is None)
    return max(0, MAX_PEOPLE - len(people(db, owner_id, ids)) - links)


def take_over(db: Session, plan_id: str, user_id: str) -> TakeOver:
    """Whether this member could own the plan."""
    if not has_own_access(db, user_id):
        return "needs_subscription"
    theirs = owned_plan_ids(db, user_id) | {plan_id}
    links = sum(1 for i in pending_invites(db, theirs) if i.user_id is None)
    if len(people(db, user_id, theirs)) + links > MAX_PEOPLE:
        return "too_many_people"
    return "yes"


def _hold(db: Session, owner_id: str) -> None:
    """One change at a time to who an owner shares with, so two phones can't
    both take the last place."""
    db.query(User.id).filter(User.id == owner_id).with_for_update(key_share=True).one()


# ── Inviting ──────────────────────────────────────────────────────────────────


def link(invite: PlanInvite) -> str:
    return f"{settings.SITE_URL}/join?code={invite.code}"


def known_people(db: Session, plan_id: str, owner_id: str) -> list[User]:
    """Who the owner shares another plan with, and could add to this one."""
    others = owned_plan_ids(db, owner_id) - {plan_id}
    in_others = db.query(PlanMember.user_id).filter(PlanMember.plan_id.in_(others))
    ids = {user_id for (user_id,) in in_others} - people(db, owner_id, [plan_id]) - {owner_id}
    return sorted(db.query(User).filter(User.id.in_(ids)), key=lambda u: u.name)


def invite(db: Session, plan_id: str, owner_id: str, user_id: str | None) -> PlanInvite:
    """A link for one more person, or a notice to someone the owner already
    shares another plan with, who takes no new place. Does not commit."""
    _hold(db, owner_id)
    if user_id is not None:
        if user_id not in {u.id for u in known_people(db, plan_id, owner_id)}:
            raise CantShare("They're already in this plan, or you don't share another with them.")
    elif places_left(db, owner_id) == 0:
        raise CantShare("You can share your plans with up to three people.")
    row = PlanInvite(
        plan_id=plan_id,
        code=secrets.token_urlsafe(16),
        user_id=user_id,
        expires_at=datetime.now(UTC) + timedelta(days=INVITE_DAYS),
    )
    db.add(row)
    db.flush()
    return row


def find_invite(db: Session, code: str, user_id: str | None, *, hold: bool = False) -> PlanInvite:
    query = db.query(PlanInvite).filter(PlanInvite.code == code)
    row = (query.with_for_update() if hold else query).first()
    if row is None or (row.user_id is not None and row.user_id != user_id):
        raise NoInvite
    return row


def invite_state(db: Session, row: PlanInvite) -> InviteState:
    if row.accepted_by is not None:
        return "used"
    if row.expires_at <= datetime.now(UTC):
        return "expired"
    return "open" if plan_is_covered(db, row.plan_id) else "paused"


# ── Joining and leaving ───────────────────────────────────────────────────────


def accounts_in_both(db: Session, plan_id: str, user_id: str) -> list[BankAccount]:
    """The user's own open accounts, in their other plans, that are open in
    this one too. A bank alert can only go to one of them."""
    open_ = db.query(BankAccount).filter(
        BankAccount.closed_at.is_(None), BankAccount.account_number.isnot(None)
    )
    here = {account_number(a) for a in open_.filter(BankAccount.plan_id == plan_id)} - {None}
    if not here:
        return []
    mine = open_.filter(
        BankAccount.added_by == user_id,
        BankAccount.plan_id != plan_id,
        BankAccount.plan_id.in_(member_plan_ids(user_id)),
    )
    return [a for a in mine if account_number(a) in here]


def join(db: Session, code: str, user_id: str) -> tuple[str, bool, set[str]]:
    """Put the user in the plan the invite is for. Returns the plan, whether
    they're new in it, and their other plans that had one of its accounts,
    which is closed there. Does not commit."""
    row = find_invite(db, code, user_id, hold=True)
    if is_member(db, row.plan_id, user_id):
        return row.plan_id, False, set()
    state = invite_state(db, row)
    if state == "paused":
        raise CantShare("This plan is locked until its owner renews.")
    if state != "open":
        raise CantShare("This invite can't be used any more. Ask for a new one.")
    both = accounts_in_both(db, row.plan_id, user_id)
    for account in both:
        close(db, user_id, account)
    db.add(PlanMember(plan_id=row.plan_id, user_id=user_id, role=PlanRole.member))
    row.accepted_by = user_id
    db.flush()
    return row.plan_id, True, {a.plan_id for a in both}


def leave(db: Session, plan_id: str, user_id: str, by: str) -> None:
    """Take a member out of a plan. Its transactions stay; the accounts they
    added close there, so they can add them to a plan of their own. Does not
    commit."""
    theirs = db.query(BankAccount).filter(
        BankAccount.plan_id == plan_id,
        BankAccount.added_by == user_id,
        BankAccount.closed_at.is_(None),
    )
    for account in theirs.all():
        close(db, by, account)
    # What they were told, or were about to be, about a plan that's no longer theirs.
    db.query(Nudge).filter(Nudge.plan_id == plan_id, Nudge.user_id == user_id).delete(
        synchronize_session=False
    )
    db.query(WaitingPush).filter(
        WaitingPush.user_id == user_id,
        WaitingPush.transaction_id.in_(
            select(Transaction.id).where(Transaction.plan_id == plan_id)
        ),
    ).delete(synchronize_session=False)
    db.query(PlanMember).filter(
        PlanMember.plan_id == plan_id, PlanMember.user_id == user_id
    ).delete(synchronize_session=False)
    db.flush()


def hand_over(db: Session, plan_id: str, owner_id: str, to: str) -> None:
    """Make another member the owner; the old one stays as a member. Does not
    commit."""
    _hold(db, to)
    seats = {m.user_id: m for m in db.query(PlanMember).filter(PlanMember.plan_id == plan_id)}
    if to not in seats or to == owner_id:
        raise CantShare("Choose someone else in this plan.")
    verdict = take_over(db, plan_id, to)
    if verdict == "needs_subscription":
        raise CantShare("They need a subscription of their own first.")
    if verdict == "too_many_people":
        raise CantShare("They'd be sharing their plans with more than three people.")
    seats[owner_id].role = PlanRole.member
    seats[to].role = PlanRole.owner
    db.flush()


# ── Telling people ────────────────────────────────────────────────────────────


def tell(
    db: Session,
    user_ids: Iterable[str],
    key: str,
    words: dict[str, str],
    *,
    plan_id: str | None = None,
    context: dict | None = None,
) -> None:
    """Send each of them the update ``key``, filled in with ``words``: a plan's
    name and a person's. ``plan_id`` when they're in that plan. Commits; a
    failure is logged and the others still hear."""
    for user_id in user_ids:
        try:
            user = db.get(User, user_id)
            if user is not None:
                send_plan_update(db, user, key, words, plan_id=plan_id, context=context or {})
        except Exception:
            db.rollback()
            logger.exception("tell: %s failed for user=%s", key, user_id)


def tell_lapsed(db: Session) -> int:
    """Tell a plan's members, once each time, that its owner's subscription has
    ended and the plan is locked. Returns how many plans were told about."""
    now = datetime.now(UTC)
    rows = (
        db.query(Plan, User, Subscription.access_until)
        .join(PlanMember, PlanMember.plan_id == Plan.id)
        .join(User, User.id == PlanMember.user_id)
        .join(Subscription, Subscription.user_id == User.id)
        .filter(
            PlanMember.role == PlanRole.owner,
            Subscription.access_until < now - LAPSE_MARGIN,
            (Plan.lapse_told_at.is_(None)) | (Plan.lapse_told_at < Subscription.access_until),
        )
        .all()
    )
    told = 0
    for plan, owner, _ in rows:
        others = [uid for uid in member_ids(db, plan.id) if uid != owner.id]
        plan.lapse_told_at = now
        db.commit()
        if others:
            tell(
                db, others, "plan_lapsed", {"plan": plan.name, "name": owner.name}, plan_id=plan.id
            )
            told += 1
    return told
