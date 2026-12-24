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
Changing a plan's categories without changing its figures:
merging a category into another before deleting it, moving a group's
categories out before deleting the group, and setting the order of every
group and category at once.
"""

from __future__ import annotations

from datetime import UTC, datetime

from sqlalchemy.orm import Session

from app.models.budget import BudgetMonth
from app.models.budget_change import BudgetMove
from app.models.category import Category, CategoryGroup
from app.models.target import CategoryTarget
from app.models.transaction import Transaction, TransactionSplit
from app.models.user_category_rule import UserCategoryRule
from app.services.budget_engine import assignment_row
from app.services.categorization.rules import refresh_unsettled


def has_history(db: Session, plan_id: str, category_id: str) -> bool:
    """Whether the category ever had a transaction, a split line or money
    assigned. One without history can simply be deleted."""
    if (
        db.query(Transaction.id)
        .filter(Transaction.plan_id == plan_id, Transaction.category_id == category_id)
        .first()
    ):
        return True
    if db.query(TransactionSplit.id).filter(TransactionSplit.category_id == category_id).first():
        return True
    return (
        db.query(BudgetMonth.id)
        .filter(
            BudgetMonth.plan_id == plan_id,
            BudgetMonth.category_id == category_id,
            BudgetMonth.assigned != 0,
        )
        .first()
        is not None
    )


def in_use(db: Session, plan_id: str, category_id: str) -> bool:
    """Whether anything depends on the category: its history, or a target."""
    return (
        has_history(db, plan_id, category_id)
        or db.query(CategoryTarget.id).filter(CategoryTarget.category_id == category_id).first()
        is not None
    )


def merge(db: Session, plan_id: str, source: Category, into: Category) -> None:
    """Give ``into`` everything ``source`` has: its transactions and split
    lines, every month's Assigned, its moves in the history, the user's rules
    and its kind, unless ``into`` has its own. Each month's figures for the two
    together stay the same. The caller deletes ``source`` afterwards; its target
    and snoozes go with it.
    """
    src, dst = str(source.id), str(into.id)
    if source.kind is not None and into.kind is None:
        kind, source.kind = source.kind, None
        db.flush()  # a plan has one of each kind
        into.kind = kind
    db.query(Transaction).filter(
        Transaction.plan_id == plan_id, Transaction.category_id == src
    ).update({Transaction.category_id: dst}, synchronize_session=False)
    db.query(TransactionSplit).filter(TransactionSplit.category_id == src).update(
        {TransactionSplit.category_id: dst}, synchronize_session=False
    )

    for row in (
        db.query(BudgetMonth)
        .filter(BudgetMonth.plan_id == plan_id, BudgetMonth.category_id == src)
        .all()
    ):
        if row.assigned:
            assignment_row(db, plan_id, dst, row.month).assigned += row.assigned
        db.delete(row)

    # Moves between the two become moves within one category: drop them.
    db.query(BudgetMove).filter(
        ((BudgetMove.from_category_id == src) & (BudgetMove.to_category_id == dst))
        | ((BudgetMove.from_category_id == dst) & (BudgetMove.to_category_id == src))
    ).delete(synchronize_session=False)
    db.query(BudgetMove).filter(BudgetMove.from_category_id == src).update(
        {BudgetMove.from_category_id: dst}, synchronize_session=False
    )
    db.query(BudgetMove).filter(BudgetMove.to_category_id == src).update(
        {BudgetMove.to_category_id: dst}, synchronize_session=False
    )

    db.query(UserCategoryRule).filter(
        UserCategoryRule.plan_id == plan_id, UserCategoryRule.category_id == src
    ).update({UserCategoryRule.category_id: dst}, synchronize_session=False)
    db.flush()
    refresh_unsettled(db, plan_id)


def move_categories(db: Session, plan_id: str, group: CategoryGroup, into: CategoryGroup) -> None:
    """Move every category of ``group`` to the end of ``into``, in order."""
    last = (
        db.query(Category.sort_order)
        .filter(Category.plan_id == plan_id, Category.group_id == str(into.id))
        .order_by(Category.sort_order.desc())
        .first()
    )
    start = last.sort_order + 1 if last else 0
    moving = (
        db.query(Category)
        .filter(Category.plan_id == plan_id, Category.group_id == str(group.id))
        .order_by(Category.sort_order)
        .all()
    )
    now = datetime.now(UTC)
    for offset, cat in enumerate(moving):
        cat.group_id = str(into.id)
        cat.sort_order = start + offset
        cat.updated_at = now
    db.flush()


class LayoutError(ValueError):
    """The order sent doesn't list each of the plan's groups and categories
    exactly once."""


def set_layout(db: Session, plan_id: str, layout: list[tuple[str, list[str]]]) -> None:
    """Order every group and category: ``layout`` lists each group with its
    categories, top to bottom. A category listed under another group moves
    there."""
    groups = {str(g.id): g for g in db.query(CategoryGroup).filter_by(plan_id=plan_id).all()}
    cats = {str(c.id): c for c in db.query(Category).filter_by(plan_id=plan_id).all()}
    group_ids = [g for g, _ in layout]
    cat_ids = [c for _, ids in layout for c in ids]
    if sorted(group_ids) != sorted(groups) or sorted(cat_ids) != sorted(cats):
        raise LayoutError
    now = datetime.now(UTC)
    for g_order, (group_id, ids) in enumerate(layout):
        group = groups[group_id]
        if group.sort_order != g_order:
            group.sort_order = g_order
            group.updated_at = now
        for c_order, cat_id in enumerate(ids):
            cat = cats[cat_id]
            if cat.sort_order != c_order or str(cat.group_id) != group_id:
                cat.sort_order = c_order
                cat.group_id = group_id
                cat.updated_at = now
    db.flush()
