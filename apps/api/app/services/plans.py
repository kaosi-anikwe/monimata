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

from datetime import UTC, datetime, timedelta

from sqlalchemy import Select, exists, func, select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.currencies import DEFAULT_CURRENCY
from app.core.deps import covered, has_access
from app.models.bank_account import BankAccount
from app.models.budget import BudgetMonth
from app.models.budget_change import BudgetChange
from app.models.category import Category, CategoryGroup
from app.models.nudge import Nudge
from app.models.plan import DEFAULT_PLAN_NAME, Plan, PlanMember, PlanRole
from app.models.review_undo import ReviewUndo
from app.models.transaction import STARTING_BALANCE, Transaction, TransactionSource
from app.services.balances import balances
from app.services.budget_logic import SeedCategory, seed_categories, seed_default_categories
from app.services.plan_templates import TemplateGroup


def member_plan_ids(user_id: str) -> Select:
    """Subquery: the ids of every plan the user belongs to.

    Use it where work arrives for a user rather than a plan (bank alerts,
    emailed statements, receipts) to search that user's accounts in all
    their plans: ``BankAccount.plan_id.in_(member_plan_ids(user_id))``.
    """
    return select(PlanMember.plan_id).where(PlanMember.user_id == user_id)


# A renewal can reach us a little after the time it's for, and a bank alert
# that's dropped meanwhile is gone.
LAPSE_MARGIN = timedelta(hours=1)


def _still() -> datetime:
    return datetime.now(UTC) - LAPSE_MARGIN


def running(plan_id):  # noqa: ANN001, ANN201 — a SQL condition
    """That MoniMata works in the plan by itself: reads what the user's bank
    emails, pushes, and nudges. It stops when the plan locks, give or take
    ``LAPSE_MARGIN``. ``plan_id`` is an id or a column."""
    return covered(plan_id, _still())


def is_running(db: Session, plan_id: str) -> bool:
    return bool(db.scalar(select(running(plan_id))))


def running_plan_ids(user_id: str) -> Select:
    """``member_plan_ids``, without the plans that have stopped."""
    return member_plan_ids(user_id).where(running(PlanMember.plan_id))


def works_for(db: Session, user_id: str) -> bool:
    """Whether MoniMata still does anything for the user by itself: in a plan
    that's running, or one they could make."""
    return has_access(db, user_id, _still())


def is_member(db: Session, plan_id: str, user_id: str) -> bool:
    return bool(
        db.scalar(
            select(exists().where(PlanMember.plan_id == plan_id, PlanMember.user_id == user_id))
        )
    )


def _shown_categories(db: Session, plan_id: str) -> list[tuple[str, list[SeedCategory]]]:
    """A plan's groups and categories as it shows them: hidden ones, and groups
    with nothing else in them, are left out."""
    rows = (
        db.query(CategoryGroup.id, CategoryGroup.name, Category)
        .join(Category, Category.group_id == CategoryGroup.id)
        .filter(
            CategoryGroup.plan_id == plan_id,
            CategoryGroup.is_hidden.is_(False),
            Category.is_hidden.is_(False),
        )
        .order_by(CategoryGroup.sort_order, CategoryGroup.id, Category.sort_order, Category.id)
        .all()
    )
    groups: dict[str, tuple[str, list[SeedCategory]]] = {}
    for group_id, group_name, category in rows:
        _, categories = groups.setdefault(str(group_id), (group_name, []))
        categories.append((category.emoji, category.name, category.kind))
    return list(groups.values())


def create_plan(
    db: Session,
    user_id: str,
    name: str = DEFAULT_PLAN_NAME,
    template: list[TemplateGroup] | None = None,
    currency: str = DEFAULT_CURRENCY,
    categories_from: str | None = None,
) -> Plan:
    """Create a plan owned by ``user_id``, starting with the template's
    categories, those of the plan ``categories_from``, or the default ones.

    Flushes but does not commit.
    """
    plan = Plan(name=name, created_by=user_id, currency=currency)
    db.add(plan)
    db.flush()
    db.add(PlanMember(plan_id=plan.id, user_id=user_id, role=PlanRole.owner))
    if categories_from is not None:
        seed_categories(db, plan.id, _shown_categories(db, categories_from))
    elif template is None:
        seed_default_categories(db, plan.id)
    else:
        seed_categories(
            db,
            plan.id,
            [(g.name, [(c.emoji, c.name, c.kind) for c in g.categories]) for g in template],
        )
    return plan


def has_transactions(db: Session, plan_id: str) -> bool:
    return bool(db.scalar(select(exists().where(Transaction.plan_id == plan_id))))


def set_currency(db: Session, plan: Plan, currency: str) -> None:
    """Relabel a plan that has no transactions yet: what's assigned and its
    targets keep their numbers, and its empty accounts follow. Does not commit."""
    plan.currency = currency
    db.query(BankAccount).filter(BankAccount.plan_id == plan.id).update(
        {BankAccount.currency: currency}, synchronize_session=False
    )


def fresh_start(db: Session, plan_id: str, user_id: str) -> None:
    """Begin the plan again from what its accounts hold now. Does not commit.

    Every account starts now, with its balance as a new starting balance, so
    what came before is history (ADR 0008), and nothing is assigned. The
    categories, targets, repeats and rules stay.
    """
    # Holds back what's being added until this is done: it's then either in the
    # balances below, or counts from the new start.
    accounts = db.query(BankAccount).filter(BankAccount.plan_id == plan_id).with_for_update().all()
    held = balances(db, [a.id for a in accounts])
    now = clock.now()
    for account in accounts:
        account.first_starts_at = account.first_starts_at or account.starts_at
        account.starts_at = now
        if amount := held.get(account.id, 0):
            db.add(
                Transaction(
                    plan_id=plan_id,
                    created_by=user_id,
                    account_id=account.id,
                    date=now,
                    created_at=now,
                    amount=amount,
                    narration=STARTING_BALANCE,
                    cleaned_narration=STARTING_BALANCE.lower(),
                    type="credit" if amount > 0 else "debit",
                    source=TransactionSource.manual,
                )
            )
    # Undoing any of these would bring back what this clears.
    for model in (BudgetMonth, BudgetChange, ReviewUndo):
        db.query(model).filter(model.plan_id == plan_id).delete(synchronize_session=False)
    # What its Nudges say isn't so any more: they stay on the Nudges page as
    # read, and any kept for after quiet hours isn't sent.
    db.query(Nudge).filter(Nudge.plan_id == plan_id, Nudge.trigger_type == "nudge").update(
        {Nudge.is_opened: True, Nudge.delivered_at: func.coalesce(Nudge.delivered_at, now)},
        synchronize_session=False,
    )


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
