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

"""Erasing a user's plans when they delete their account.

The auth hub deletes the user, and the foreign keys take what hangs off them
(accounts' alerts, nudges, their AI key, their phones and the rest). Plans
belong to their members, so they're erased here first.
"""

from __future__ import annotations

from sqlalchemy.orm import Session

from app.core.deps import has_own_access
from app.models.plan import PlanMember, PlanRole
from app.services.plans import delete_plan
from app.services.together import leave


def erase_plans(db: Session, user_id: str) -> dict[str, str | None]:
    """Delete the plans only this user is in, and take them out of the shared
    ones, which stay for the others. When its owner goes, a plan passes to
    someone in it with a subscription, which keeps it open, or else to anyone;
    of several, whoever has been in it longest. Returns the shared plans' ids,
    each with its new owner if it got one. Doing it again changes nothing. Does
    not commit."""
    shared: dict[str, str | None] = {}
    for seat in db.query(PlanMember).filter(PlanMember.user_id == user_id).all():
        plan_id = seat.plan_id
        others = (
            db.query(PlanMember)
            .filter(PlanMember.plan_id == plan_id, PlanMember.user_id != user_id)
            .order_by(PlanMember.created_at, PlanMember.id)
            .all()
        )
        if not others:
            delete_plan(db, plan_id)
            continue
        shared[plan_id] = None
        if seat.role == PlanRole.owner:
            heir = next((m for m in others if has_own_access(db, m.user_id)), others[0])
            seat.role = PlanRole.member
            heir.role = PlanRole.owner
            shared[plan_id] = heir.user_id
        db.flush()
        leave(db, plan_id, user_id, by=user_id)
    db.flush()
    return shared
