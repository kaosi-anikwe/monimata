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

"""Transaction categorisation pipeline.

Tier execution order (fastest / cheapest first):
  1. UserCategoryRule exact match on cleaned_narration  -> source: exact_match     (100)
  2a. The merchant list, by whole words                  -> source: global_merchant   (90)
  2b. Regex keyword rules                               -> source: keyword           (75)
  2c. Vector similarity search (all-MiniLM-L6-v2)      -> source: vector         (70-95)
  3. Heuristic scoring engine (rapidfuzz + rules)       -> source: heuristic
  4. (Phase 5) BYOK LLM fallback                        -> source: llm
  5. Leave NULL -- surface for manual review
"""

from __future__ import annotations

import json
import logging
import re
from dataclasses import dataclass
from datetime import UTC, datetime
from functools import lru_cache
from pathlib import Path
from typing import Any

from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)

# -- Narration cleaning pipeline ----------------------------------------------

_CLEAN_LEADING_RE = re.compile(
    r"^(?:TRF\s+(?:FROM\s+)?|TRANSFER\s+FROM\s+|NIP\s+(?:TRSF\s+FRM\s+)?|"
    r"POS\s+PURCHASE\s+(?:AT\s+)?|ATM\s+WITHDRAWAL\s+(?:AT\s+)?|"
    r"DEBIT\s+ALERT[:\s]*|CREDIT\s+ALERT[:\s]*|NIBSS\s+INSTANT\s+PMT\s*)",
    re.IGNORECASE,
)
_CLEAN_TRAILING_RE = re.compile(
    r"\s*(?:VIA\s+(?:USSD|INTERNET(?:\s+BANKING)?|MOBILE(?:\s+APP)?|APP|"
    r"[A-Z]{2,5}\s+(?:MOBILE|APP|INTERNET))|ON\s+\d[\d:/\-\s]+)$",
    re.IGNORECASE,
)
_CLEAN_REF_RE = re.compile(
    r"\b(?:REF|SESN|TRAN|TXN|RRN|STAN|FT|FTN)[:/\s][\w/\-]+",
    re.IGNORECASE,
)
_CLEAN_ACCT_INLINE_RE = re.compile(r"\b(?:TO|FROM)\s+\d{6,}\b", re.IGNORECASE)
_CLEAN_LONG_NUM_RE = re.compile(r"\b\d{7,}\b")
_CLEAN_DATE_RE = re.compile(r"\b\d{1,2}[/\-]\d{1,2}[/\-]\d{2,4}\b")
_CLEAN_SPECIAL_RE = re.compile(r"[^a-z0-9\s&'\-]", re.IGNORECASE)
_CLEAN_SPACE_RE = re.compile(r"\s+")

_MAX_CLEANED_LEN = 255


def clean_narration(narration: str) -> str:
    """Deterministic narration cleaning pipeline.

    Strips protocol tokens, reference codes, account-number fragments, and date
    strings, then returns a lowercase, whitespace-normalised string stored as
    Transaction.cleaned_narration at ingestion time.
    """
    if not narration:
        return ""
    s = narration
    s = _CLEAN_LEADING_RE.sub("", s)
    s = _CLEAN_REF_RE.sub("", s)
    s = _CLEAN_TRAILING_RE.sub("", s)
    s = _CLEAN_ACCT_INLINE_RE.sub("", s)
    s = _CLEAN_DATE_RE.sub("", s)
    s = _CLEAN_LONG_NUM_RE.sub("", s)
    s = _CLEAN_TRAILING_RE.sub("", s)
    s = _CLEAN_SPECIAL_RE.sub(" ", s)
    s = s.lower()
    s = _CLEAN_SPACE_RE.sub(" ", s).strip()
    return s[:_MAX_CLEANED_LEN]


# -- Global merchant registry (loaded once at import time) -------------------


@dataclass(frozen=True)
class Merchant:
    """An entry of the merchant list. ``name`` is what a row shows, when the
    entry stands for one merchant."""

    category: str
    name: str | None = None


def _load_merchants() -> list[tuple[re.Pattern[str], Merchant]]:
    """The merchant list, longest key first so "jumia food" is tried before
    "jumia". Keys match whole words, with a plural or number after longer ones
    ("tantalizer" finds "tantalizers"; "glo" doesn't find "gloria")."""
    path = Path(__file__).parent / "global_merchants.json"
    try:
        raw: dict[str, Any] = json.loads(path.read_text(encoding="utf-8"))
        entries = [(k.lower(), Merchant(**v)) for k, v in raw.items() if not k.startswith("_")]
    except Exception:
        logger.exception("Failed to load global_merchants.json -- merchant tier disabled")
        return []
    entries.sort(key=lambda e: len(e[0]), reverse=True)
    return [
        (
            # "_" and "+" are lost in cleaning, so a key's are matched as spaces.
            re.compile(
                rf"(?<![a-z0-9]){re.escape(re.sub(r'[_+]+', ' ', key).strip())}"
                rf"(?:s|\d+)?(?![a-z0-9])"
            ),
            merchant,
        )
        for key, merchant in entries
    ]


_MERCHANTS: list[tuple[re.Pattern[str], Merchant]] = _load_merchants()


def merchants_in(text: str) -> list[Merchant]:
    """The merchant list's entries found in ``text``, most specific first."""
    text = text.lower()
    return [merchant for pattern, merchant in _MERCHANTS if pattern.search(text)]


@lru_cache(maxsize=4096)
def merchant_name(text: str) -> str | None:
    """The display name of the merchant ``text`` names, when the list knows it."""
    return next((m.name for m in merchants_in(text) if m.name), None)


# -- Keyword / regex rules (Tier 2b) -----------------------------------------

KEYWORD_RULES: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"airtime|recharge|vtu|dnd", re.IGNORECASE), "Airtime & Data"),
    (re.compile(r"data\s+(?:subscription|plan|bundle)", re.IGNORECASE), "Airtime & Data"),
    (re.compile(r"salary|payroll|wages", re.IGNORECASE), "Income"),
    (re.compile(r"received\s+from", re.IGNORECASE), "Income"),
    (re.compile(r"cash\s+withdrawal|atm", re.IGNORECASE), "Cash"),
    (re.compile(r"rent|landlord|caution\s+fee", re.IGNORECASE), "Rent"),
    (re.compile(r"hospital|pharmacy|clinic|medical|health", re.IGNORECASE), "Healthcare"),
    (re.compile(r"school\s+fees|tuition|university|college", re.IGNORECASE), "Education"),
    (re.compile(r"fuel|petrol|gas\s+station", re.IGNORECASE), "Transport"),
]


# -- Helpers -----------------------------------------------------------------


def _find_category_by_name(db: Session, plan_id: str, name: str) -> str | None:
    """Resolve a canonical merchant category name to a user category id.

    Falls through three strategies so users whose categories are named
    differently from the canonical registry still get a match:

    1. Substring ilike on the full canonical name (e.g. "Groceries" in "Food & Groceries").
    2. Word-token ilike — try each meaningful word (≥4 chars) from the canonical
       name individually (e.g. "Food" from "Food & Dining" matches category "Food").
    3. rapidfuzz token_set_ratio fuzzy match against all visible categories
       — catches minor spelling differences (e.g. "Transport" → "Transportation").
       Threshold: 65 to avoid bad guesses.
    """
    from rapidfuzz import fuzz as rfuzz

    from app.models.category import Category

    # 1. Full-name substring match.
    cat = (
        db.query(Category)
        .filter(
            Category.plan_id == plan_id,
            Category.name.ilike(f"%{name}%"),
            ~Category.is_hidden,
        )
        .first()
    )
    if cat:
        return cat.id

    # 2. Word-token fallback: split on whitespace / & / - / /
    tokens = [w for w in re.split(r"[\s&\-/]+", name) if len(w) >= 4]
    for token in tokens:
        cat = (
            db.query(Category)
            .filter(
                Category.plan_id == plan_id,
                Category.name.ilike(f"%{token}%"),
                ~Category.is_hidden,
            )
            .first()
        )
        if cat:
            return cat.id

    # 3. Fuzzy fallback against all visible categories.
    all_cats = db.query(Category).filter(Category.plan_id == plan_id, ~Category.is_hidden).all()
    best_id: str | None = None
    best_score: int = 0
    for c in all_cats:
        score = int(rfuzz.token_set_ratio(name, c.name))
        if score > best_score:
            best_score, best_id = score, c.id
    if best_score >= 65:
        return best_id

    return None


# Cosine distance threshold for vector matches (0 = identical, 2 = opposite).
# 0.25 corresponds to roughly cosine similarity ≥ 0.75.
_VECTOR_DISTANCE_THRESHOLD = 0.25


def _vector_lookup(db: Session, plan_id: str, key: str) -> tuple[str, int] | None:
    """Find the nearest UserCategoryRule embedding by cosine distance.

    Returns (category_id, confidence 70-95) or None.
    Only runs when sentence-transformers is available; silently skips otherwise
    so the pipeline degrades gracefully if the worker hasn't embedded any rules yet.
    """
    from app.models.user_category_rule import UserCategoryRule

    # Skip if no rules with embeddings exist yet.
    has_embeddings = (
        db.query(UserCategoryRule.id)
        .filter(
            UserCategoryRule.plan_id == plan_id,
            UserCategoryRule.embedding.isnot(None),
        )
        .first()
    )
    if not has_embeddings:
        return None

    try:
        from app.services.categorization.embeddings import encode

        query_vec = encode(key)
    except Exception:
        logger.exception("Vector lookup: encode() failed — skipping vector tier")
        return None

    # pgvector cosine distance operator: <=>
    from sqlalchemy import text

    row = db.execute(
        text(
            """
            SELECT category_id,
                   (embedding <=> CAST(:vec AS vector)) AS distance
            FROM user_category_rules
            WHERE plan_id = :pid
              AND embedding IS NOT NULL
            ORDER BY embedding <=> CAST(:vec AS vector)
            LIMIT 1
            """
        ),
        {"vec": str(query_vec), "pid": plan_id},
    ).fetchone()

    if row is None or row.distance > _VECTOR_DISTANCE_THRESHOLD:
        return None

    # Scale distance [0, threshold] → confidence [95, 70]
    confidence = int(95 - (row.distance / _VECTOR_DISTANCE_THRESHOLD) * 25)
    return str(row.category_id), confidence


# -- Main pipeline -----------------------------------------------------------


def categorize_transaction(db: Session, tx: Any) -> str | None:
    """Run the full categorisation pipeline for a single transaction.

    Returns the matched category_id (or None if uncategorised) and writes
    categorization_source + category_confidence back onto tx so the caller
    commits a single consistent snapshot.
    """
    from app.models.user_category_rule import UserCategoryRule

    key = tx.cleaned_narration or clean_narration(tx.narration)
    if not key:
        return None

    # If the user wrote a memo, append it to the search text for keyword and
    # heuristic tiers.  Tier 1 (exact-match cache) and Tier 2a (merchant tokens)
    # remain narration-only — the cache key must be stable, and merchant tokens
    # are too specific to apply against user-authored free text.
    memo_suffix = f" {tx.memo.lower().strip()}" if getattr(tx, "memo", None) else ""
    extended_key = f"{key}{memo_suffix}"

    # Tier 1: UserCategoryRule exact match
    rule = (
        db.query(UserCategoryRule)
        .filter(
            UserCategoryRule.plan_id == tx.plan_id,
            UserCategoryRule.cleaned_narration == key,
        )
        .first()
    )
    if rule:
        rule.hit_count += 1
        rule.last_triggered = datetime.now(UTC)
        tx.categorization_source = "exact_match"
        tx.category_confidence = 100
        return str(rule.category_id)

    # Tier 2a: the merchant list
    for merchant in merchants_in(key):
        cat_id = _find_category_by_name(db, tx.plan_id, merchant.category)
        if cat_id:
            tx.categorization_source = "global_merchant"
            tx.category_confidence = 90
            return cat_id

    # Tier 2b: regex keyword rules
    for pattern, category_name in KEYWORD_RULES:
        if pattern.search(extended_key):
            cat_id = _find_category_by_name(db, tx.plan_id, category_name)
            if cat_id:
                tx.categorization_source = "keyword"
                tx.category_confidence = 75
                return cat_id

    # Tier 2c: vector similarity search against UserCategoryRule embeddings
    vec_result = _vector_lookup(db, tx.plan_id, key)
    if vec_result:
        cat_id, confidence = vec_result
        tx.categorization_source = "vector"
        tx.category_confidence = confidence
        return cat_id

    # Tier 3: heuristic scoring engine (fuzzy candidate + multi-factor rules)
    from app.services.categorization.scoring import HeuristicEngine

    result = HeuristicEngine().run(db, tx, extended_key)
    if result:
        cat_id, confidence = result
        tx.categorization_source = "heuristic"
        tx.category_confidence = confidence
        return cat_id

    # Tier 4 (Phase 5): BYOK LLM fallback -- handled by run_llm_categorization Celery task.
    # categorize_transactions enqueues it for any transactions that reach this point.
    return None


# -- Review-queue suggestions ------------------------------------------------


def get_category_suggestions(
    db: Session,
    tx: Any,
    limit: int = 3,
) -> list[dict[str, Any]]:
    """Return up to ``limit`` ranked category suggestions for an uncategorised transaction.

    Each suggestion is a dict with keys: category_id, category_name, confidence, source.
    Results are deduplicated by category_id and ordered by confidence descending.
    Used by GET /transactions/review-queue.
    """
    from app.models.category import Category
    from app.models.user_category_rule import UserCategoryRule
    from app.services.categorization.scoring import HeuristicEngine

    key = tx.cleaned_narration or clean_narration(tx.narration)
    suggestions: list[dict[str, Any]] = []
    seen: set[str] = set()

    # Memo extends the search key for keyword and heuristic tiers only.
    # Tier 1 (exact match) and Tier 2a (merchant tokens) remain narration-only.
    memo_suffix = f" {tx.memo.lower().strip()}" if getattr(tx, "memo", None) else ""
    extended_key = f"{key}{memo_suffix}"

    def _add(cat_id: str, confidence: int, source: str) -> None:
        if cat_id in seen:
            return
        cat = db.get(Category, cat_id)
        if cat and not cat.is_hidden:
            seen.add(cat_id)
            suggestions.append(
                {
                    "category_id": cat_id,
                    "category_name": cat.name,
                    "confidence": confidence,
                    "source": source,
                }
            )

    if not key:
        return []

    # Tier 1: exact match
    rule = (
        db.query(UserCategoryRule)
        .filter(
            UserCategoryRule.plan_id == tx.plan_id,
            UserCategoryRule.cleaned_narration == key,
        )
        .first()
    )
    if rule:
        _add(str(rule.category_id), 100, "exact_match")

    # Tier 2a: global merchant
    for merchant in merchants_in(key):
        if len(suggestions) >= limit:
            break
        cat_id = _find_category_by_name(db, tx.plan_id, merchant.category)
        if cat_id:
            _add(cat_id, 90, "global_merchant")

    # Tier 2b: keyword rules
    for pattern, category_name in KEYWORD_RULES:
        if len(suggestions) >= limit:
            break
        if pattern.search(extended_key):
            cat_id = _find_category_by_name(db, tx.plan_id, category_name)
            if cat_id:
                _add(cat_id, 75, "keyword")

    # Tier 3: heuristic engine candidates (scored, not just the winner)
    if len(suggestions) < limit:
        engine = HeuristicEngine()
        candidates = engine._get_candidates(db, tx.plan_id, extended_key)  # noqa: SLF001
        history = engine._get_history(db, tx.plan_id)  # noqa: SLF001
        from app.services.categorization.scoring import ScoringContext

        context = ScoringContext(tx=tx, history=history)
        scored = []
        for candidate in candidates:
            total = candidate.base_weight
            for comp in engine.components:
                total += comp.calculate_score(context, candidate)
            scored.append((candidate.category_id, min(total, 100)))
        scored.sort(key=lambda x: x[1], reverse=True)
        for cat_id, confidence in scored:
            if len(suggestions) >= limit:
                break
            _add(cat_id, confidence, "heuristic")

    return suggestions[:limit]
