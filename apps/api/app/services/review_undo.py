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

"""Undoing what the user did in Review.

``Undoable`` notes each Transaction as it was before a change, and those the
change added or removed, and a Category it added. ``undo`` puts them all back,
unless one has changed since.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import DateTime, inspect
from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from app.models.category import Category
from app.models.review_undo import ReviewUndo
from app.models.transaction import Transaction, TransactionSource, TransactionSplit
from app.services.categorization.rules import refresh_rules
from app.services.category_admin import in_use as category_in_use

KEPT_FOR = timedelta(days=1)


class ChangedSince(Exception):
    """A Transaction was edited after the change to undo."""


_COLUMNS = {
    attr.key: attr.columns[0] for attr in inspect(Transaction).mapper.column_attrs
}  # attribute name → column


def _dump(tx: Transaction) -> dict[str, Any]:
    row = {}
    for name in _COLUMNS:
        value = getattr(tx, name)
        row[name] = value.isoformat() if isinstance(value, datetime) else value
    return {
        "row": row,
        "splits": [
            {"category_id": s.category_id, "amount": s.amount, "memo": s.memo} for s in tx.splits
        ],
    }


def _load(row: dict[str, Any]) -> dict[str, Any]:
    values = {
        name: datetime.fromisoformat(value)
        if value is not None and isinstance(_COLUMNS[name].type, DateTime)
        else value
        for name, value in row.items()
    }
    values["source"] = TransactionSource(row["source"])
    return values


def _splits(kept: dict[str, Any]) -> list[TransactionSplit]:
    return [TransactionSplit(**line) for line in kept["splits"]]


class Undoable:
    """Call ``keep`` before changing a Transaction, ``remove`` in place of
    deleting one, ``added`` for a new one, then ``save``. ``brought`` is for a
    Category made or shown again for it."""

    def __init__(self, db: Session, plan_id: str, user_id: str) -> None:
        self._db = db
        self._plan_id = plan_id
        self._user_id = user_id
        self._kept: dict[str, tuple[Transaction, dict[str, Any]]] = {}
        self._removed: list[dict[str, Any]] = []
        self._added: list[Transaction] = []
        self._category: dict[str, Any] | None = None

    def keep(self, tx: Transaction) -> None:
        if str(tx.id) not in self._kept:
            self._kept[str(tx.id)] = (tx, _dump(tx))

    def remove(self, tx: Transaction) -> None:
        self._removed.append(self._kept.pop(str(tx.id), (tx, _dump(tx)))[1])
        self._db.delete(tx)

    def added(self, tx: Transaction) -> None:
        self._added.append(tx)

    def brought(self, category: Category, *, made: bool, new_group: bool) -> None:
        """Before showing the Category again, or after making it."""
        self._category = {
            "id": str(category.id),
            "made": made,
            "group_made": new_group,
            "hidden": category.is_hidden,
            "group_hidden": category.group.is_hidden,
        }

    def save(self) -> str | None:
        """Returns the id to undo it by, or None when nothing changed. Flushes."""
        self._db.flush()
        self._kept = {i: (tx, was) for i, (tx, was) in self._kept.items() if _dump(tx) != was}
        if not (self._kept or self._removed or self._added or self._category):
            return None
        now = datetime.now(UTC)
        for tx, _ in self._kept.values():
            tx.updated_at = now
        self._db.flush()
        saved = ReviewUndo(
            plan_id=self._plan_id,
            user_id=self._user_id,
            before={
                "changed": [
                    {**kept, "after": tx.updated_at.isoformat()} for tx, kept in self._kept.values()
                ],
                "removed": self._removed,
                "added": [
                    {"id": str(tx.id), "after": tx.updated_at.isoformat()} for tx in self._added
                ],
                "category": self._category,
            },
        )
        self._db.add(saved)
        self._db.flush()
        return str(saved.id)


def _still_there(db: Session, kept: list[dict[str, Any]]) -> bool:
    """Whether the Categories these had are all still in the Plan."""
    wanted = {k["row"]["category_id"] for k in kept} | {
        line["category_id"] for k in kept for line in k["splits"]
    }
    wanted.discard(None)
    return db.query(Category.id).filter(Category.id.in_(wanted)).count() == len(wanted)


def _take_away(db: Session, plan_id: str, brought: dict[str, Any]) -> None:
    """Remove the Category that was added, or hide it again, unless something
    else uses it by now."""
    category = db.get(Category, brought["id"])
    if category is None or category_in_use(db, plan_id, str(category.id)):
        return
    group = category.group
    if not brought["made"]:
        category.is_hidden = brought["hidden"]
        group.is_hidden = brought["group_hidden"]
        db.flush()
        return
    db.delete(category)
    db.flush()
    empty = db.query(Category.id).filter(Category.group_id == group.id).first() is None
    if brought["group_made"] and empty:
        db.expire(group)
        db.delete(group)
        db.flush()


def undo(db: Session, saved: ReviewUndo) -> None:
    """Put everything back as it was. Raises ``ChangedSince``, without changing
    anything, when that's no longer possible. Flushes."""
    plan_id = str(saved.plan_id)
    changed = saved.before["changed"]
    added = saved.before["added"]
    removed = saved.before["removed"]
    now = {
        str(t.id): t
        for t in db.query(Transaction)
        .filter(Transaction.id.in_([c["row"]["id"] for c in changed] + [a["id"] for a in added]))
        .with_for_update()
        .populate_existing()
    }
    for tx_id, after in [(c["row"]["id"], c["after"]) for c in changed] + [
        (a["id"], a["after"]) for a in added
    ]:
        if tx_id not in now or now[tx_id].updated_at != datetime.fromisoformat(after):
            raise ChangedSince
    if not _still_there(db, changed + removed):
        raise ChangedSince

    merchants = {tx.merchant for tx in now.values()}
    for a in added:
        db.delete(now[a["id"]])
    # Links to a removed one wait until it's back.
    links = {c["row"]["id"]: c["row"]["possible_duplicate_of"] for c in changed}
    for c in changed:
        tx = now[c["row"]["id"]]
        for name, value in _load(c["row"]).items():
            setattr(tx, name, value)
        tx.possible_duplicate_of = None
        tx.splits = _splits(c)
    db.flush()
    back = []
    for kept in removed:
        tx = Transaction(**_load(kept["row"]))
        tx.splits = _splits(kept)
        links[str(tx.id)] = tx.possible_duplicate_of
        tx.possible_duplicate_of = None
        db.add(tx)
        back.append(tx)
    db.flush()
    for tx in [now[c["row"]["id"]] for c in changed] + back:
        link = links[str(tx.id)]
        if link is not None:
            tx.possible_duplicate_of = link
            # Written as it is, or the update would stamp it with now.
            flag_modified(tx, "updated_at")
    db.delete(saved)
    db.flush()
    refresh_rules(db, plan_id, merchants | {tx.merchant for tx in back})
    if brought := saved.before["category"]:
        _take_away(db, plan_id, brought)


def purge(db: Session) -> None:
    """Forget what can no longer be undone."""
    db.query(ReviewUndo).filter(ReviewUndo.created_at < datetime.now(UTC) - KEPT_FOR).delete(
        synchronize_session=False
    )
    db.commit()
