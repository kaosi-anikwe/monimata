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

"""Plans and membership (ADR 0005)."""

from __future__ import annotations

from sqlalchemy import Select, select
from sqlalchemy.orm import Session

from app.core.currencies import DEFAULT_CURRENCY
from app.models.budget import BudgetMonth
from app.models.plan import DEFAULT_PLAN_NAME, Plan, PlanMember, PlanRole
from app.models.transaction import Transaction
from app.services.budget_logic import seed_categories, seed_default_categories
from app.services.plan_templates import TemplateGroup


def member_plan_ids(user_id: str) -> Select:
    """Subquery: the ids of every plan the user belongs to.

    Use it where work arrives for a user rather than a plan (bank alerts,
    emailed statements, receipts) to search that user's accounts in all
    their plans: ``BankAccount.plan_id.in_(member_plan_ids(user_id))``.
    """
    return select(PlanMember.plan_id).where(PlanMember.user_id == user_id)


def create_plan(
    db: Session,
    user_id: str,
    name: str = DEFAULT_PLAN_NAME,
    template: list[TemplateGroup] | None = None,
    currency: str = DEFAULT_CURRENCY,
) -> Plan:
    """Create a plan owned by ``user_id``, starting with the template's
    categories, or the default ones without a template.

    Flushes but does not commit.
    """
    plan = Plan(name=name, created_by=user_id, currency=currency)
    db.add(plan)
    db.flush()
    db.add(PlanMember(plan_id=plan.id, user_id=user_id, role=PlanRole.owner))
    if template is None:
        seed_default_categories(db, plan.id)
    else:
        seed_categories(
            db,
            plan.id,
            [(g.name, [(c.emoji, c.name, c.kind) for c in g.categories]) for g in template],
        )
    return plan


def delete_plan(db: Session, plan_id: str) -> None:
    """Delete a plan and everything in it. Does not commit.

    Rows that point at the plan's categories without cascading (transactions,
    split lines, assignments) go first; deleting the plan then cascades to the
    rest. Nudges keep existing, with their category reference cleared.
    """
    db.query(Transaction).filter(Transaction.plan_id == plan_id).delete(
        synchronize_session=False
    )  # split lines and AI usage logs cascade from transactions
    db.query(BudgetMonth).filter(BudgetMonth.plan_id == plan_id).delete(synchronize_session=False)
    db.query(Plan).filter(Plan.id == plan_id).delete(synchronize_session=False)
