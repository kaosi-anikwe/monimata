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

"""Choosing a Category for a Transaction. See the package's docstring for the
tiers and what each source means."""

from __future__ import annotations

import logging
import re
from collections.abc import Iterable, Iterator
from dataclasses import dataclass
from datetime import timedelta
from enum import StrEnum
from functools import cached_property
from itertools import islice
from typing import Any

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core import clock
from app.models.category import Category, CategoryGroup
from app.models.transaction import PREDICTED, Transaction
from app.models.user_category_rule import UserCategoryRule
from app.services.categorization.kinds import CategoryKind, home_for
from app.services.categorization.merchants import (
    is_bank_charge,
    kind_of,
    known_kinds,
    merchant_key,
    merchants_in,
    note_of,
    party_of,
    says_reversal,
)
from app.services.categorization.scoring import (
    HeuristicEngine,
    ScoringContext,
    fuzzy_candidates,
)

logger = logging.getLogger(__name__)

KEYWORDS: list[tuple[re.Pattern[str], CategoryKind]] = [
    (re.compile(pattern, re.IGNORECASE), kind)
    for pattern, kind in (
        (r"\b(?:airtime|recharge|vtu|dnd)\b", CategoryKind.internet),
        (r"\bdata\s+(?:subscription|plan|bundle)\b|\bmobile\s+data\b", CategoryKind.internet),
        (r"\belectricity\b|\b(?:nepa|phcn)\b", CategoryKind.electricity),
        (r"\b(?:rent|landlord|caution\s+fee)\b", CategoryKind.rent),
        (r"\b(?:hospital|pharmacy|clinic|medical|chemist)\b", CategoryKind.health),
        (r"\b(?:school\s+fees|tuition)\b", CategoryKind.school_fees),
        (r"\b(?:fuel|petrol|filling\s+station|gas\s+station)\b", CategoryKind.fuel),
        (r"\b(?:supermarket|supermart|grocer(?:y|ies))\b", CategoryKind.groceries),
        (r"\b(?:restaurant|eatery|bukka|shawarma|suya)\b", CategoryKind.eating_out),
    )
]

# Cosine distance a vector match may have (0 = identical). 0.25 is roughly a
# similarity of 0.75.
_VECTOR_DISTANCE = 0.25
# How far back a reversal looks for the debit it returns.
_REVERSAL_DAYS = 30
# How far back "used most" looks, for suggestions when nothing else is known.
_HABIT_DAYS = 90


@dataclass(frozen=True)
class Choice:
    """A Category for a Transaction, and which tier gave it."""

    category_id: str
    source: str
    confidence: int


class Categoriser:
    """What a Plan knows about its Merchants, loaded once for many Transactions."""

    def __init__(self, db: Session, plan_id: str) -> None:
        self.db = db
        self.plan_id = plan_id
        self._scorer = HeuristicEngine()

    @cached_property
    def categories(self) -> dict[str, Category]:
        """The Categories the user still uses, in Plan order."""
        rows = (
            self.db.query(Category)
            .join(CategoryGroup, CategoryGroup.id == Category.group_id)
            .filter(
                Category.plan_id == self.plan_id,
                ~Category.is_hidden,
                ~CategoryGroup.is_hidden,
            )
            .order_by(CategoryGroup.sort_order, Category.sort_order)
        )
        return {str(c.id): c for c in rows}

    @cached_property
    def by_kind(self) -> dict[str, Category]:
        """Where each kind of Merchant goes: the Category of that kind, or else
        the one where the user files such Merchants, when it's always the same
        one. So KFC filed under their own "Chop money" says where Domino's goes."""
        filed: dict[str, set[str]] = {}
        for merchant, rule in self.rules.items():
            if (kind := kind_of(merchant)) is not None:
                filed.setdefault(kind, set()).add(str(rule.category_id))
        theirs = {
            kind: self.categories[next(iter(used))]
            for kind, used in filed.items()
            if len(used) == 1
        }
        return theirs | {c.kind: c for c in self.categories.values() if c.kind}

    @cached_property
    def rules(self) -> dict[str, UserCategoryRule]:
        rows = self.db.query(UserCategoryRule).filter(UserCategoryRule.plan_id == self.plan_id)
        return {r.merchant: r for r in rows if str(r.category_id) in self.categories}

    @cached_property
    def _recent(self) -> list[Any]:
        """The last 45 days' categorised Transactions, for the scoring rules."""
        since = clock.now() - timedelta(days=45)
        return (
            self.db.query(Transaction.category_id, Transaction.amount, Transaction.date)
            .filter(
                Transaction.plan_id == self.plan_id,
                Transaction.date >= since,
                Transaction.category_id.is_not(None),
            )
            .all()
        )

    @cached_property
    def _habits(self) -> list[str]:
        """The Categories the user spends in most often."""
        rows = (
            self.db.query(Transaction.category_id)
            .filter(
                Transaction.plan_id == self.plan_id,
                Transaction.type == "debit",
                Transaction.category_id.is_not(None),
                Transaction.date >= clock.now() - timedelta(days=_HABIT_DAYS),
            )
            .group_by(Transaction.category_id)
            .order_by(func.count().desc())
        )
        used = [str(category_id) for (category_id,) in rows]
        return [c for c in used if c in self.categories]

    # ── Money out ────────────────────────────────────────────────────────────

    def _tiers(self, tx: Transaction, *, vectors: bool, floor: int) -> Iterator[Choice]:
        """Every tier's answer, surest first. ``floor`` is the least a scored
        match needs."""
        key = tx.merchant or merchant_key(tx)
        if key and (rule := self.rules.get(key)) is not None:
            if rule.agreed:
                yield Choice(str(rule.category_id), "exact_match", 100)
            else:
                yield Choice(str(rule.category_id), "last_choice", 85)

        if is_bank_charge(tx):
            home = self.by_kind.get(CategoryKind.bank_charges)
            if home is not None:
                yield Choice(str(home.id), "bank_charge", 100)
            elif key and (last := self._last_of(key)) is not None:
                yield Choice(last, "last_choice", 85)

        for kind in known_kinds(tx):
            if (home := home_for(kind, self.by_kind)) is not None:
                yield Choice(str(home.id), "global_merchant", 90)

        for kind in self._hinted(tx):
            if (home := home_for(kind, self.by_kind)) is not None:
                yield Choice(str(home.id), "keyword", 75)

        if not key:
            return
        if vectors and (near := self._nearest(key)) is not None:
            yield near

        context = ScoringContext(tx=tx, history=self._recent)
        candidates = fuzzy_candidates(
            key,
            (
                (merchant, self.categories[str(rule.category_id)])
                for merchant, rule in self.rules.items()
            ),
        )
        for candidate, score in self._scorer.rank(context, candidates):
            if score >= floor:
                yield Choice(candidate.category_id, "heuristic", min(score, 100))

    def _hinted(self, tx: Transaction) -> list[CategoryKind]:
        """Kinds the Description's words, its note or the memo point to."""
        words = f"{party_of(tx)} {note_of(tx)}"
        hints = [kind for pattern, kind in KEYWORDS if pattern.search(words)]
        return list(dict.fromkeys([*hints, *(m.kind for m in merchants_in(note_of(tx)))]))

    def _last_of(self, merchant: str) -> str | None:
        """Where this Merchant's last Transaction went, whoever chose it."""
        row = (
            self.db.query(Transaction.category_id)
            .filter(
                Transaction.plan_id == self.plan_id,
                Transaction.merchant == merchant,
                Transaction.type == "debit",
                Transaction.category_id.in_(self.categories),
            )
            .order_by(Transaction.date.desc())
            .first()
        )
        return str(row[0]) if row else None

    def _nearest(self, key: str) -> Choice | None:
        """The rule whose Merchant means most nearly the same, by embedding."""
        if not any(r.embedding is not None for r in self.rules.values()):
            return None
        try:
            from app.services.categorization.embeddings import encode

            distance = UserCategoryRule.embedding.cosine_distance(encode(key))
        except Exception:
            logger.exception("Vector lookup: encode() failed — skipping vector tier")
            return None
        row = (
            self.db.query(UserCategoryRule.category_id, distance.label("distance"))
            .filter(
                UserCategoryRule.plan_id == self.plan_id,
                UserCategoryRule.embedding.is_not(None),
                UserCategoryRule.category_id.in_(self.categories),
            )
            .order_by(distance)
            .first()
        )
        if row is None or row.distance > _VECTOR_DISTANCE:
            return None
        confidence = int(95 - row.distance / _VECTOR_DISTANCE * 25)
        return Choice(str(row.category_id), "vector", confidence)

    def choose(self, tx: Transaction, *, vectors: bool = True) -> Choice | None:
        """The Category for money out, or None when nothing says."""
        return next(self._tiers(tx, vectors=vectors, floor=75), None)

    def missing_kind(self, tx: Transaction) -> CategoryKind | None:
        """What this Merchant is for, when the Plan has no Category for it."""
        if is_bank_charge(tx):
            kinds = [CategoryKind.bank_charges]
        else:
            kinds = known_kinds(tx) or self._hinted(tx)
        return next((k for k in kinds if home_for(k, self.by_kind) is None), None)

    def suggestions(self, tx: Transaction, limit: int = 3) -> list[Category]:
        """Categories to offer for a Transaction, likeliest first: what the
        tiers say, then the ones the user spends in most."""
        if tx.type == "credit":
            spent = self.spent_on(tx.merchant or merchant_key(tx))
            likely: Iterator[str] = iter([spent] if spent else [])
        else:
            likely = (c.category_id for c in self._tiers(tx, vectors=False, floor=60))
        found = list(islice(dict.fromkeys(likely), limit))
        found += [c for c in self._habits if c not in found]
        return [self.categories[c] for c in found[:limit]]

    # ── Money in ─────────────────────────────────────────────────────────────

    def spent_on(self, merchant: str | None) -> str | None:
        """The Category of what the user last spent with a Merchant."""
        return self._last_of(merchant) if merchant else None

    def _answered(self, merchant: str) -> set[str | None]:
        """What the user said this Merchant's money in was: Categories for
        Refunds, None for Income."""
        return {
            str(category_id) if category_id else None
            for (category_id,) in self.db.query(Transaction.category_id)
            .filter(
                Transaction.plan_id == self.plan_id,
                Transaction.merchant == merchant,
                Transaction.type == "credit",
                Transaction.transfer_id.is_(None),
                Transaction.confirmed_at.is_not(None),
            )
            .distinct()
        }

    def _reversed(self, tx: Transaction) -> str | None:
        """The Category of the debit a reversal returns: the last one of the
        same amount in the account."""
        row = (
            self.db.query(Transaction.category_id)
            .filter(
                Transaction.account_id == tx.account_id,
                Transaction.amount == -tx.amount,
                Transaction.transfer_id.is_(None),
                Transaction.date <= tx.date,
                Transaction.date >= tx.date - timedelta(days=_REVERSAL_DAYS),
            )
            .order_by(Transaction.date.desc())
            .first()
        )
        return str(row[0]) if row and str(row[0]) in self.categories else None

    def look_at_credit(self, tx: Transaction) -> None:
        """Decide whether money in is Income or a Refund. A reversal is a
        Prediction. Money from someone the user has paid stays Income while
        Review asks, so a friend's transfer never inflates a Category."""
        merchant = tx.merchant or merchant_key(tx)
        tx.possible_refund = False
        said = self._answered(merchant) if merchant else set()
        if len(said) == 1:
            always = next(iter(said))
            if always in self.categories:
                _set(tx, Choice(always, "exact_match", 100))
            return
        if says_reversal(tx):
            back_to = self._reversed(tx)
            if back_to is not None:
                _set(tx, Choice(back_to, "reversal", 95))
            else:
                tx.possible_refund = True
            return
        tx.possible_refund = self._paid_before(merchant)

    def _paid_before(self, merchant: str | None) -> bool:
        return (
            merchant is not None
            and self.db.query(Transaction.id)
            .filter(
                Transaction.plan_id == self.plan_id,
                Transaction.merchant == merchant,
                Transaction.type == "debit",
                Transaction.transfer_id.is_(None),
            )
            .first()
            is not None
        )


def _set(tx: Transaction, choice: Choice) -> None:
    tx.category_id = choice.category_id
    tx.categorization_source = choice.source
    tx.category_confidence = choice.confidence


class Filed(StrEnum):
    """What became of a Transaction. ``unknown`` is for the user's AI key."""

    filed = "filed"
    income = "income"
    transfer = "transfer"
    unknown = "unknown"


def file_transaction(categoriser: Categoriser, tx: Transaction, *, vectors: bool = True) -> Filed:
    """Give a new Transaction its Category, or leave it for Review. Flushes."""
    from app.services.transfers import could_be_half, possible_halves

    db = categoriser.db
    if tx.type == "credit":
        out = [
            debit
            for debit in possible_halves(db, categoriser.plan_id, [tx]).get(str(tx.id), [])
            if could_be_half(debit)
        ]
        # The other half may have been given a Category before this one came.
        for debit in out:
            if debit.categorization_source in PREDICTED:
                _set_none(debit)
        if not out:
            categoriser.look_at_credit(tx)
        db.flush()
        return Filed.transfer if out else Filed.filed if tx.category_id else Filed.income

    choice = categoriser.choose(tx, vectors=vectors)
    if choice is None or choice.source in ("heuristic", "vector", "keyword", "last_choice"):
        halves = (
            possible_halves(db, categoriser.plan_id, [tx]).get(str(tx.id), [])
            if could_be_half(tx)
            else []
        )
        if halves:
            # One question, about both.
            for credit in halves:
                credit.possible_refund = False
            db.flush()
            return Filed.transfer
    if choice is None:
        return Filed.unknown
    _set(tx, choice)
    db.flush()
    return Filed.filed


def _set_none(tx: Transaction) -> None:
    tx.category_id = None
    tx.categorization_source = None
    tx.category_confidence = 0


def file_transactions(db: Session, txs: Iterable[Transaction]) -> dict[str, Filed]:
    """File each Transaction that has no Category and could have one. Returns
    what became of each, by id. Flushes."""
    known: dict[str, Categoriser] = {}
    done: dict[str, Filed] = {}
    for tx in txs:
        if tx.category_id is not None or tx.transfer_id is not None or tx.is_split:
            continue
        categoriser = known.setdefault(str(tx.plan_id), Categoriser(db, str(tx.plan_id)))
        done[str(tx.id)] = file_transaction(categoriser, tx)
    return done


def predict_waiting(
    db: Session, plan_id: str, txs: Iterable[Transaction], categoriser: Categoriser | None = None
) -> list[Transaction]:
    """Predict again for money out still without a Category, after the user
    chose one for its Merchant or added the Category it needs. What may be half
    of a Transfer is asked about first. Returns the ones that changed. Flushes."""
    from app.services.transfers import could_be_half, possible_halves

    categoriser = categoriser or Categoriser(db, plan_id)
    waiting = [
        tx
        for tx in txs
        if tx.type == "debit"
        and tx.category_id is None
        and tx.confirmed_at is None
        and not tx.is_split
    ]
    halves = possible_halves(db, plan_id, [tx for tx in waiting if could_be_half(tx)])
    changed = []
    for tx in waiting:
        if str(tx.id) in halves:
            continue
        # The user is reviewing now, so even their own rule only predicts here.
        choice = categoriser.choose(tx, vectors=False)
        if choice is None:
            continue
        source = "last_choice" if choice.source == "exact_match" else choice.source
        _set(tx, Choice(choice.category_id, source, choice.confidence))
        changed.append(tx)
    db.flush()
    return changed
