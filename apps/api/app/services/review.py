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

"""Review: the Transactions waiting for the user (``in_review``).

``read`` arranges them into groups of the same Merchant with the same
Prediction, and cards for the rest. A card asks one thing: which Category,
whether it's a Transfer, whether it's a Refund, or whether two are the same.

History never waits in Review. ``read_history`` arranges what's left of it to
sort (``unsorted``) the same way, for Reports, and it takes the same answers.
One about history teaches the Merchant's rule and changes only history.

Everything the user does here can be undone (``review_undo``).
"""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Literal

from sqlalchemy import func, or_
from sqlalchemy.orm import Query, Session, joinedload, selectinload

from app.models.bank_account import BankAccount
from app.models.category import Category, CategoryGroup
from app.models.transaction import Transaction, TransactionSource, in_review, unsorted
from app.services import transfers
from app.services.categorization.kinds import KINDS, CategoryKind
from app.services.categorization.merchants import is_withdrawal
from app.services.categorization.pipeline import Categoriser, file_transaction, predict_waiting
from app.services.categorization.rules import refresh_rules
from app.services.review_undo import Undoable

# How many cards are read at once. The app reads again once they're answered.
CARDS = 50
# And how many of history's Merchants, which can be hundreds.
MERCHANTS = 50

Ask = Literal["category", "transfer", "refund", "duplicate"]


def _in_plan(db: Session, plan_id: str) -> Query[Transaction]:
    return (
        db.query(Transaction)
        .join(BankAccount, BankAccount.id == Transaction.account_id)
        .filter(Transaction.plan_id == plan_id)
    )


def waiting(db: Session, plan_id: str) -> Query[Transaction]:
    return _in_plan(db, plan_id).filter(in_review())


def history(db: Session, plan_id: str) -> Query[Transaction]:
    """What's left to sort from before the accounts started."""
    return _in_plan(db, plan_id).filter(unsorted())


def unanswered(db: Session, plan_id: str) -> Query[Transaction]:
    """What the user can still answer about, in either."""
    return _in_plan(db, plan_id).filter(or_(in_review(), unsorted()))


# ── Reading it ───────────────────────────────────────────────────────────────


@dataclass
class Offer:
    """What the user can choose from: the Prediction, other likely Categories,
    and one to add when the Plan has none for this Merchant."""

    category: Category | None = None
    suggestions: list[Category] = field(default_factory=list)
    add: CategoryKind | None = None


@dataclass
class Card:
    ask: Ask
    transaction: Transaction
    offer: Offer = field(default_factory=Offer)
    # What could be the Transfer's other half.
    halves: list[Transaction] = field(default_factory=list)
    # The cash account, when cash was withdrawn.
    to_account: BankAccount | None = None
    duplicate_of: Transaction | None = None


@dataclass
class Group:
    transactions: list[Transaction]
    offer: Offer


@dataclass
class Review:
    total: int
    groups: list[Group]
    cards: list[Card]


class Questions:
    """What Review asks about each of some Transactions that wait in it."""

    def __init__(self, db: Session, plan_id: str, txs: list[Transaction]) -> None:
        self.halves = transfers.possible_halves(
            db,
            plan_id,
            [t for t in txs if t.category_id is None and transfers.could_be_half(t)],
        )
        self.cash = (
            transfers.open_cash_account(db, plan_id)
            # In history it was spent: the cash account may not go back that far.
            if any(is_withdrawal(t) and not t.not_transfer and t.counts for t in txs)
            else None
        )

    def about(self, tx: Transaction) -> Ask:
        if tx.possible_duplicate_of is not None:
            return "duplicate"
        if tx.type == "credit":
            return "refund"
        withdrawn = (
            self.cash is not None
            and self.cash.id != tx.account_id
            and tx.counts
            and tx.category_id is None
            and not tx.not_transfer
            and is_withdrawal(tx)
        )
        return "transfer" if withdrawn or str(tx.id) in self.halves else "category"


def _offer(categoriser: Categoriser, tx: Transaction) -> Offer:
    predicted = categoriser.categories.get(str(tx.category_id)) if tx.category_id else None
    others = [c for c in categoriser.suggestions(tx, limit=4) if c is not predicted]
    asks_for = categoriser.missing_kind(tx) if tx.type == "debit" else None
    return Offer(
        category=tx.category if tx.category_id else None,
        suggestions=others[:3],
        add=asks_for if tx.category_id is None else None,
    )


def read(db: Session, plan_id: str) -> Review:
    """What waits in Review, newest first; groups with the most first."""
    return _arrange(db, plan_id, past=False)


def read_history(db: Session, plan_id: str) -> Review:
    """History to sort. Every Merchant is a group, even with one Transaction,
    and those the most was spent with come first: they say the most about where
    money goes."""
    return _arrange(db, plan_id, past=True)


def _arrange(db: Session, plan_id: str, *, past: bool) -> Review:
    txs = (
        (history if past else waiting)(db, plan_id)
        .options(joinedload(Transaction.account), selectinload(Transaction.splits))
        .order_by(Transaction.date.desc(), Transaction.created_at.desc())
        .all()
    )
    categoriser = Categoriser(db, plan_id)
    questions = Questions(db, plan_id, txs)
    halves, cash = questions.halves, questions.cash

    single: list[tuple[Ask, Transaction]] = []
    alike: dict[tuple[str, str | None], list[Transaction]] = {}
    for tx in txs:
        about = questions.about(tx)
        if about == "category":
            alike.setdefault((tx.merchant or str(tx.id), tx.category_id), []).append(tx)
        else:
            single.append((about, tx))
    order = {str(t.id): n for n, t in enumerate(txs)}
    if past:
        together = sorted(alike.values(), key=lambda same: sum(t.amount for t in same))[:MERCHANTS]
    else:
        together = [same for same in alike.values() if len(same) > 1]
        together.sort(key=lambda same: (-len(same), order[str(same[0].id)]))
        single += [("category", same[0]) for same in alike.values() if len(same) == 1]
    groups = [Group(same, _offer(categoriser, same[0])) for same in together]
    single.sort(key=lambda s: order[str(s[1].id)])
    single = single[:CARDS]
    twins = {
        str(t.id): t
        for t in db.query(Transaction).filter(
            Transaction.id.in_([t.possible_duplicate_of for about, t in single])
        )
    }
    return Review(
        total=len(txs),
        groups=groups,
        cards=[
            Card(
                about,
                tx,
                Offer() if about == "duplicate" else _offer(categoriser, tx),
                halves=halves.get(str(tx.id), [])[:3] if about == "transfer" else [],
                to_account=cash if about == "transfer" and str(tx.id) not in halves else None,
                duplicate_of=twins.get(str(tx.possible_duplicate_of)),
            )
            for about, tx in single
        ],
    )


# ── What the user says ───────────────────────────────────────────────────────


def only_history(txs: list[Transaction]) -> bool:
    """Whether an answer was about history, which changes nothing in the Plan."""
    return bool(txs) and not any(tx.counts for tx in txs)


def settle(tx: Transaction, category_id: str | None) -> None:
    """The user's word on a Transaction's Category. None: it's Income."""
    tx.splits.clear()
    tx.is_split = False
    tx.category_id = category_id
    tx.categorization_source = "manual" if category_id else None
    tx.category_confidence = 100 if category_id else 0
    tx.possible_refund = False
    tx.confirmed_at = datetime.now(UTC)


def after_choice(
    db: Session, plan_id: str, txs: Iterable[Transaction], change: Undoable | None = None
) -> None:
    """Work out the Merchants' rules again, and predict their others that had
    no Category, in Review and in history. Flushes.

    A choice about history only teaches the rule. It doesn't reach into the
    Plan, and the user saw the Merchant's others in history and left them."""
    db.flush()
    chosen = [t for t in txs if t.type == "debit" and t.merchant]
    refresh_rules(db, plan_id, {t.merchant for t in chosen})
    merchants = {t.merchant for t in chosen if t.counts}
    if not merchants:
        return
    others = (
        unanswered(db, plan_id)
        .filter(
            Transaction.merchant.in_(merchants),
            Transaction.category_id.is_(None),
            Transaction.possible_duplicate_of.is_(None),
        )
        .all()
    )
    if change is not None:
        for tx in others:
            change.keep(tx)
    predict_waiting(db, plan_id, others)


def _asked(db: Session, plan_id: str, ids: Iterable[str]) -> list[Transaction]:
    """The ones not answered yet: another member may have been faster."""
    return unanswered(db, plan_id).filter(Transaction.id.in_(list(ids))).all()


def confirm(db: Session, change: Undoable, plan_id: str, ids: Iterable[str]) -> list[Transaction]:
    """These are right as they are: Predictions, and money in that's Income.
    Money out without a Category has nothing to confirm, and is left."""
    done = []
    for tx in _asked(db, plan_id, ids):
        if tx.possible_duplicate_of is not None or (tx.type == "debit" and not tx.predicted):
            continue
        change.keep(tx)
        tx.confirmed_at = datetime.now(UTC)
        tx.possible_refund = False
        done.append(tx)
    after_choice(db, plan_id, done, change)
    return done


def categorise(
    db: Session, change: Undoable, plan_id: str, ids: Iterable[str], category_id: str | None
) -> list[Transaction]:
    """These belong in this Category. None is for money in: it's Income."""
    done = []
    for tx in _asked(db, plan_id, ids):
        if category_id is None and tx.type == "debit":
            continue
        change.keep(tx)
        settle(tx, category_id)
        done.append(tx)
    after_choice(db, plan_id, done, change)
    return done


def others_like(db: Session, tx: Transaction) -> Query[Transaction]:
    """The same Merchant's others going the same way: in Review, or in history
    when it's history too."""
    pile = waiting if tx.counts else history
    return pile(db, str(tx.plan_id)).filter(
        Transaction.merchant == tx.merchant,
        Transaction.type == tx.type,
        Transaction.id != tx.id,
        Transaction.possible_duplicate_of.is_(None),
    )


def is_transfer(
    db: Session,
    change: Undoable,
    tx: Transaction,
    match: Transaction | None,
    account: BankAccount,
    user_id: str,
) -> None:
    """The user says money out went to ``account``: ``match`` there is its
    other half, or MoniMata records one."""
    passed_over = _other_candidates(db, tx, match)
    if match is not None:
        passed_over += _other_candidates(db, match, tx)
    change.keep(tx)
    if match is not None:
        change.keep(match)
    other = transfers.mark(db, tx, account, match, user_id)
    if match is None:
        change.added(other)
    _look_again(db, change, passed_over)


def not_a_transfer(db: Session, change: Undoable, tx: Transaction) -> None:
    """The user says it isn't one: it's predicted like any other, and so is the
    money in it might have been."""
    passed_over = _other_candidates(db, tx, None)
    change.keep(tx)
    tx.not_transfer = True
    db.flush()
    predict_waiting(db, str(tx.plan_id), [tx])
    _look_again(db, change, passed_over)


def _other_candidates(db: Session, tx: Transaction, match: Transaction | None) -> list[Transaction]:
    found = transfers.possible_halves(db, str(tx.plan_id), [tx]).get(str(tx.id), [])
    return [half for half in found if match is None or half.id != match.id]


def _look_again(db: Session, change: Undoable, txs: list[Transaction]) -> None:
    """These aren't half of that Transfer after all. Money in may be a Refund,
    and money out can be predicted."""
    for tx in txs:
        change.keep(tx)
        if tx.type == "debit":
            predict_waiting(db, str(tx.plan_id), [tx])
            continue
        for debit in _other_candidates(db, tx, None):
            change.keep(debit)
        file_transaction(Categoriser(db, str(tx.plan_id)), tx, vectors=False)


def _standing(tx: Transaction) -> int:
    """Which of two records of one payment is the bank's own."""
    if tx.locked:
        return 2
    return 0 if tx.source == TransactionSource.manual else 1


def same_one(db: Session, change: Undoable, tx: Transaction, other: Transaction) -> Transaction:
    """The two are one payment. The bank's record stays, with what the user
    said about either. Returns it."""
    keep, drop = (tx, other) if _standing(tx) > _standing(other) else (other, tx)
    change.keep(keep)
    change.keep(drop)
    keep.possible_duplicate_of = None
    told = drop.confirmed_at is not None and keep.confirmed_at is None
    if keep.transfer_id is None and drop.transfer_id is not None:
        transfers.clear_category(keep)
        keep.transfer_id = drop.transfer_id
    elif keep.transfer_id is None and told:
        keep.category_id = drop.category_id
        keep.categorization_source = drop.categorization_source
        keep.category_confidence = drop.category_confidence
        keep.confirmed_at = drop.confirmed_at
        keep.possible_refund = False
        keep.is_split = drop.is_split
        keep.splits = transfers.copy_splits(drop)
    keep.memo = keep.memo or drop.memo
    keep.recurrence_id = keep.recurrence_id or drop.recurrence_id
    refs = drop.external_ref, drop.statement_ref
    change.remove(drop)
    db.flush()  # a reference belongs to one transaction at a time
    keep.external_ref = keep.external_ref or refs[0]
    keep.statement_ref = keep.statement_ref or refs[1]
    db.flush()
    if keep.category_id is None and keep.transfer_id is None and not keep.is_split:
        file_transaction(Categoriser(db, str(keep.plan_id)), keep, vectors=False)
    refresh_rules(db, str(keep.plan_id), [keep.merchant, drop.merchant])
    return keep


def two_different(db: Session, change: Undoable, tx: Transaction) -> None:
    """Both happened. This one is then reviewed like any other."""
    change.keep(tx)
    tx.possible_duplicate_of = None
    db.flush()


# ── Adding the Category a Merchant needs ─────────────────────────────────────


def add_kind(db: Session, change: Undoable, plan_id: str, kind: CategoryKind) -> Category:
    """The Plan's Category of ``kind``: shown again when it was hidden, made
    when there's none. Flushes."""
    info = KINDS[kind]
    category = db.query(Category).filter(Category.plan_id == plan_id, Category.kind == kind).first()
    if category is not None:
        change.brought(category, made=False, new_group=False)
        category.is_hidden = False
        category.group.is_hidden = False
        db.flush()
        return category
    group, new_group = _group_named(db, plan_id, info.group)
    group.is_hidden = False
    last = db.query(func.max(Category.sort_order)).filter(Category.group_id == group.id).scalar()
    category = Category(
        plan_id=plan_id,
        group=group,
        name=info.name,
        emoji=info.emoji,
        kind=kind,
        sort_order=0 if last is None else last + 1,
    )
    db.add(category)
    db.flush()
    change.brought(category, made=True, new_group=new_group)
    return category


def predict_all(
    db: Session,
    plan_id: str,
    change: Undoable | None = None,
    *,
    for_history: Iterable[Transaction] | None = None,
) -> None:
    """Predict again for everything without a Category, after the Plan gained
    one. Flushes.

    ``for_history`` is what was filed when it was added while sorting history:
    only history is predicted then, without those Merchants' others, which the
    user left."""
    pile = unanswered if for_history is None else history
    query = pile(db, plan_id).filter(
        Transaction.category_id.is_(None), Transaction.possible_duplicate_of.is_(None)
    )
    if for_history is not None:
        left = {t.merchant for t in for_history if t.merchant}
        query = query.filter(or_(Transaction.merchant.is_(None), Transaction.merchant.not_in(left)))
    txs = query.all()
    if change is not None:
        for tx in txs:
            change.keep(tx)
    predict_waiting(db, plan_id, txs)


def _group_named(db: Session, plan_id: str, name: str) -> tuple[CategoryGroup, bool]:
    """The Plan's group of that name, and whether it had to be made."""
    groups = (
        db.query(CategoryGroup)
        .filter(CategoryGroup.plan_id == plan_id)
        .order_by(CategoryGroup.sort_order)
        .all()
    )
    group = next((g for g in groups if g.name.casefold() == name.casefold()), None)
    if group is not None:
        return group, False
    group = CategoryGroup(
        plan_id=plan_id,
        name=name,
        sort_order=groups[-1].sort_order + 1 if groups else 0,
    )
    db.add(group)
    db.flush()
    return group, True
