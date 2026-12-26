# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""
Making, undoing and redoing changes to Assigned.

A change's moves are amounts added to and taken from categories' Assigned,
so undoing one subtracts what it added, whatever else happened since: other
members' changes in between don't make an undo wrong. Undoing a move after
the receiving category spent the money leaves it overspent, as YNAB does.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, date, datetime

from sqlalchemy.orm import Session

from app.models.budget_change import BudgetChange, BudgetMove
from app.services.budget_engine import assignment_row, month_start


@dataclass(frozen=True)
class Move:
    """Money from one place to another; ``None`` is Ready to Assign."""

    from_category_id: str | None
    to_category_id: str | None
    amount: int


def _apply(db: Session, plan_id: str, month: date, moves: list[BudgetMove], sign: int) -> None:
    for move in moves:
        if move.from_category_id is not None:
            assignment_row(db, plan_id, move.from_category_id, month).assigned -= sign * move.amount
        if move.to_category_id is not None:
            assignment_row(db, plan_id, move.to_category_id, month).assigned += sign * move.amount


def record(
    db: Session,
    plan_id: str,
    user_id: str | None,
    kind: str,
    month: date,
    moves: list[Move],
) -> BudgetChange | None:
    """Apply ``moves`` to Assigned as one change and keep it in the history.

    Empty moves are dropped, and a negative one is turned round, so the
    history only holds money that went somewhere. Returns ``None`` when
    nothing moved. The caller commits.
    """
    kept = [
        BudgetMove(
            position=i,
            from_category_id=m.from_category_id if m.amount > 0 else m.to_category_id,
            to_category_id=m.to_category_id if m.amount > 0 else m.from_category_id,
            amount=abs(m.amount),
        )
        for i, m in enumerate(mv for mv in moves if mv.amount != 0)
    ]
    if not kept:
        return None
    change = BudgetChange(
        plan_id=plan_id, created_by=user_id, kind=kind, month=month_start(month), moves=kept
    )
    db.add(change)
    _apply(db, plan_id, change.month, kept, 1)
    db.flush()
    return change


def undo(db: Session, change: BudgetChange) -> None:
    """Take a change's moves back out of Assigned. The caller commits."""
    _apply(db, change.plan_id, change.month, change.moves, -1)
    change.undone_at = datetime.now(UTC)


def redo(db: Session, change: BudgetChange) -> None:
    """Put an undone change's moves back. The caller commits."""
    _apply(db, change.plan_id, change.month, change.moves, 1)
    change.undone_at = None
