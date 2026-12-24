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

"""Modular heuristic scoring engine, the last tier that runs without an AI key.

Candidates are the Categories of the user's rules whose Merchants look like this
one's. Each scoring rule is a self-contained ScoringComponent that returns a
signed modifier for a candidate.

To add a rule: implement ScoringComponent and append an instance to the
components list in HeuristicEngine.__init__.
"""

from __future__ import annotations

from abc import ABC, abstractmethod
from collections.abc import Iterable
from datetime import UTC, datetime, timedelta
from typing import TYPE_CHECKING, Any, NamedTuple

from rapidfuzz import fuzz

from app.core.money import MILLIUNITS
from app.services.categorization.kinds import CategoryKind

if TYPE_CHECKING:
    from app.models.category import Category

# ---------------------------------------------------------------------------
# Configuration constants
# ---------------------------------------------------------------------------

# Minimum rapidfuzz token_sort_ratio to be surfaced as a fuzzy candidate
_FUZZY_CANDIDATE_THRESHOLD: int = 60

# Category name fragments that are income-only (debit txs should never match)
_INCOME_FRAGMENTS: frozenset[str] = frozenset(
    {"income", "salary", "dividend", "refund", "interest"}
)

# What's paid monthly (temporal rule applies): by kind, and by name for a
# Category the user made up.
_RECURRING_KINDS: frozenset[str] = frozenset(
    {
        CategoryKind.rent,
        CategoryKind.internet,
        CategoryKind.streaming,
        CategoryKind.gym,
        CategoryKind.car_loan,
        CategoryKind.personal_loan,
    }
)
_RECURRING_FRAGMENTS: frozenset[str] = frozenset(
    {"rent", "insurance", "internet", "subscription", "streaming", "dues", "premium"}
)

# The amounts a kind of spending usually has, by the name in the table below.
_BRACKET_OF: dict[str, str] = {
    CategoryKind.internet: "airtime",
    CategoryKind.eating_out: "food",
    CategoryKind.transport: "transport",
    CategoryKind.ride_hailing: "transport",
}

# Amount bracket table: (kind or name fragment, min_inclusive, max_exclusive, modifier)
# in milliunits of naira: the bands describe Nigerian spending (airtime under
# ₦10,000 is usual, over ₦50,000 isn't). First matching row wins.
_N = MILLIUNITS  # one naira
_ANY = 10**18
_AMOUNT_BRACKETS: list[tuple[str, int, int, int]] = [
    ("airtime", 0, 10_000 * _N, +20),
    ("airtime", 10_000 * _N, 50_000 * _N, 0),
    ("airtime", 50_000 * _N, _ANY, -60),
    ("food", 0, 5_000 * _N, +15),
    ("food", 5_000 * _N, 50_000 * _N, 0),
    ("food", 50_000 * _N, _ANY, -30),
    ("transport", 0, 3_000 * _N, +15),
    ("transport", 3_000 * _N, 50_000 * _N, 0),
    ("transport", 50_000 * _N, _ANY, -20),
]


# ---------------------------------------------------------------------------
# Data contracts
# ---------------------------------------------------------------------------


class CandidateCategory(NamedTuple):
    """A category surfaced by fuzzy narration matching."""

    category_id: str
    category_name: str
    base_weight: int  # rapidfuzz score 0–100
    kind: str | None = None


def fuzzy_candidates(key: str, known: Iterable[tuple[str, Category]]) -> list[CandidateCategory]:
    """The Categories of the known Merchants that look like ``key``, each with
    its likeliest Merchant's score."""
    best: dict[str, CandidateCategory] = {}
    for merchant, category in known:
        score = int(fuzz.token_sort_ratio(key, merchant))
        if score < _FUZZY_CANDIDATE_THRESHOLD:
            continue
        category_id = str(category.id)
        if category_id not in best or score > best[category_id].base_weight:
            best[category_id] = CandidateCategory(category_id, category.name, score, category.kind)
    return list(best.values())


class ScoringContext:
    """Read-only execution context passed to every ScoringComponent."""

    def __init__(self, tx: Any, history: list[Any]) -> None:
        self.tx = tx  # Active Transaction ORM object
        self.history = history  # User transactions from the last 45 days with a category


# ---------------------------------------------------------------------------
# Abstract base
# ---------------------------------------------------------------------------


class ScoringComponent(ABC):
    @abstractmethod
    def calculate_score(self, context: ScoringContext, candidate: CandidateCategory) -> int:
        """Return a signed integer modifier to adjust candidate confidence."""
        ...


# ---------------------------------------------------------------------------
# Concrete components
# ---------------------------------------------------------------------------


class TransactionTypeRule(ScoringComponent):
    """Penalise income-only categories when the transaction is a debit.

    A -100 modifier immediately pushes the candidate's total score below the
    confidence threshold, effectively eliminating it from contention.
    """

    def calculate_score(self, context: ScoringContext, candidate: CandidateCategory) -> int:
        if context.tx.type != "debit":
            return 0
        if any(frag in candidate.category_name.lower() for frag in _INCOME_FRAGMENTS):
            return -100
        return 0


class AmountBracketRule(ScoringComponent):
    """Adjust confidence based on whether the transaction amount is plausible for the category."""

    def calculate_score(self, context: ScoringContext, candidate: CandidateCategory) -> int:
        amount = abs(context.tx.amount)
        name = _BRACKET_OF.get(candidate.kind or "") or candidate.category_name.lower()
        for fragment, lo, hi, modifier in _AMOUNT_BRACKETS:
            if fragment in name and lo <= amount < hi:
                return modifier
        return 0


class TemporalPatternRule(ScoringComponent):
    """Boost recurring-expense categories when a matching amount appeared recently (28-32 days).

    Allows ±10 % amount variance to handle rounding differences across billing cycles.
    """

    def calculate_score(self, context: ScoringContext, candidate: CandidateCategory) -> int:
        if candidate.kind not in _RECURRING_KINDS and not any(
            frag in candidate.category_name.lower() for frag in _RECURRING_FRAGMENTS
        ):
            return 0

        target = abs(context.tx.amount)
        lo = int(target * 0.90)
        hi = int(target * 1.10)
        cutoff = datetime.now(UTC) - timedelta(days=32)

        for h in context.history:
            if h.category_id != candidate.category_id:
                continue
            tx_date: datetime = h.date if h.date.tzinfo else h.date.replace(tzinfo=UTC)
            if tx_date < cutoff:
                continue
            if lo <= abs(h.amount) <= hi:
                return +40

        return 0


# ---------------------------------------------------------------------------
# Engine
# ---------------------------------------------------------------------------


class HeuristicEngine:
    """Holds the scoring components and ranks candidates by them."""

    def __init__(self) -> None:
        # Extend this list to add new scoring rules -- no other changes needed.
        self.components: list[ScoringComponent] = [
            TransactionTypeRule(),
            AmountBracketRule(),
            TemporalPatternRule(),
        ]

    def rank(
        self, context: ScoringContext, candidates: Iterable[CandidateCategory]
    ) -> list[tuple[CandidateCategory, int]]:
        """Each candidate with its score, best first."""
        scored = [
            (c, c.base_weight + sum(rule.calculate_score(context, c) for rule in self.components))
            for c in candidates
        ]
        return sorted(scored, key=lambda s: s[1], reverse=True)
