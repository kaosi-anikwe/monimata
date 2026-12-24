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

"""The evening nudge to review.

At 19:00 on the user's clock, when Transactions wait in Review: one Nudge a day at
most. After three evenings without the user reviewing anything it stops, until
they do (``reviewed``).
"""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import func
from sqlalchemy.orm import Session, selectinload

from app.core import clock
from app.models.bank_account import BankAccount
from app.models.nudge import Nudge
from app.models.transaction import Transaction, in_review
from app.models.user import User
from app.services.nudge_engine import NUDGE, create_nudge, user_zone, wants_push
from app.services.plans import member_plan_ids
from app.services.update_copy import say, voice_of

EVENING = 19
# Evenings in a row without an answer before it stops.
PATIENCE = 3
REVIEW_WAITING = "review_waiting"


def reviewed(db: Session, user_id: str) -> None:
    """The user reviewed something, so the evenings count from the start."""
    db.query(User).filter(User.id == user_id, User.review_nudges > 0).update(
        {"review_nudges": 0}, synchronize_session=False
    )


def _most_waiting(db: Session, user_id: str) -> tuple[str, int] | None:
    """The user's Plan with the most in Review, and how many."""
    count = func.count()
    row = (
        db.query(Transaction.plan_id, count)
        .join(BankAccount, BankAccount.id == Transaction.account_id)
        .filter(Transaction.plan_id.in_(member_plan_ids(user_id)), in_review())
        .group_by(Transaction.plan_id)
        .order_by(count.desc())
        .first()
    )
    return (str(row[0]), int(row[1])) if row else None


def nudge_to_review(db: Session, now: datetime | None = None) -> list[str]:
    """Nudge everyone for whom it's evening. Safe to run more than once in it.
    Returns the ids of the users who got one."""
    now = now or clock.now()
    nudged = []
    users = (
        db.query(User)
        .options(selectinload(User.push_devices))
        .filter(User.review_nudges < PATIENCE)
        .all()
    )
    for user in users:
        local = now.astimezone(user_zone(user))
        if local.hour != EVENING or user.review_nudged_on == local.date():
            continue
        if not wants_push(user, NUDGE):
            continue
        waiting = _most_waiting(db, str(user.id))
        if waiting is None:
            continue
        plan_id, n = waiting
        voice = voice_of(user.nudge_settings)
        # The last one's count is out of date.
        db.query(Nudge).filter(
            Nudge.user_id == user.id, Nudge.context["nudge_type"].astext == REVIEW_WAITING
        ).delete(synchronize_session=False)
        user.review_nudges += 1
        user.review_nudged_on = local.date()
        create_nudge(
            db,
            user,
            NUDGE,
            "1 transaction to review" if n == 1 else f"{n} transactions to review",
            say("review_waiting_one" if n == 1 else "review_waiting", voice),
            context={"nudge_type": REVIEW_WAITING, "screen": "review"},
            plan_id=plan_id,
        )
        db.commit()
        nudged.append(str(user.id))
    return nudged
