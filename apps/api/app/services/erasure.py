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

from app.models.plan import PlanMember, PlanRole
from app.services.plans import delete_plan


def erase_plans(db: Session, user_id: str) -> list[str]:
    """Delete the plans only this user is in, and take them out of the shared
    ones, which stay for the others. The member who has been in a plan longest
    owns it when its owner goes. Returns the shared plans' ids. Doing it again
    changes nothing. Does not commit."""
    shared = []
    for seat in db.query(PlanMember).filter(PlanMember.user_id == user_id).all():
        next_owner = (
            db.query(PlanMember)
            .filter(PlanMember.plan_id == seat.plan_id, PlanMember.user_id != user_id)
            .order_by(PlanMember.role != PlanRole.owner, PlanMember.created_at, PlanMember.id)
            .first()
        )
        if next_owner is None:
            delete_plan(db, seat.plan_id)
            continue
        if seat.role == PlanRole.owner:
            next_owner.role = PlanRole.owner
        shared.append(seat.plan_id)
        db.delete(seat)
    db.flush()
    return shared
