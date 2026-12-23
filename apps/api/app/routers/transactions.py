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
Transactions router — list, detail, patch (re-categorize), split, manual entry, delete.
"""

from __future__ import annotations

import logging
from datetime import UTC, datetime
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.database import get_db
from app.core.deps import CurrentPlan, get_current_plan
from app.models.bank_account import BankAccount
from app.models.category import Category
from app.models.transaction import (
    STARTING_BALANCE,
    Transaction,
    TransactionSource,
    TransactionSplit,
    counts_in_plan,
    needs_category,
)
from app.schemas.transactions import (
    CategorySuggestion,
    ClusterCategorizeRequest,
    ClusterCategorizeResponse,
    ClustersResponse,
    ConfirmCategoryRequest,
    ManualTransactionRequest,
    OtherHalf,
    RepeatRequest,
    RepeatResponse,
    ReviewQueueItem,
    TransactionDetailResponse,
    TransactionListResponse,
    TransactionPatchRequest,
    TransactionResponse,
    TransactionSplitItem,
    TransactionSplitRequest,
    TransactionTypeFilter,
    TransferCreateRequest,
    TransferMarkRequest,
)
from app.services import recurring, transfers
from app.services.categorization import clean_narration, get_category_suggestions
from app.services.statements import resize_splits
from app.ws_manager import notify_plan

logger = logging.getLogger(__name__)
router = APIRouter()


# ── Helpers ───────────────────────────────────────────────────────────────────


def _get_tx_or_404(db: Session, tx_id: str, plan_id: str) -> Transaction:
    tx = (
        db.query(Transaction)
        .filter(Transaction.id == tx_id, Transaction.plan_id == plan_id)
        .first()
    )
    if tx is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Transaction not found")
    return tx


def _changed(db: Session, plan: CurrentPlan) -> None:
    """Tell the plan's members' phones that a transaction changed."""
    notify_plan(db, plan.id, ["transactions", "budget", "accounts"])


def _refuse(detail: str, code: int = status.HTTP_422_UNPROCESSABLE_CONTENT) -> HTTPException:
    return HTTPException(status_code=code, detail=detail)


def _category(db: Session, plan: CurrentPlan, category_id: UUID) -> Category:
    cat = (
        db.query(Category)
        .filter(Category.id == str(category_id), Category.plan_id == plan.id)
        .first()
    )
    if cat is None:
        raise _refuse("Category not found")
    return cat


def _open_account(db: Session, plan: CurrentPlan, account_id: UUID) -> BankAccount:
    account = (
        db.query(BankAccount)
        .filter(BankAccount.id == str(account_id), BankAccount.plan_id == plan.id)
        .first()
    )
    if account is None:
        raise _refuse("Account not found")
    if account.closed_at is not None:
        raise _refuse("That account is closed. Reopen it first.")
    return account


def _not_in_the_future(when: datetime) -> None:
    if clock.local_date(when) > clock.today():
        raise _refuse("The date can't be in the future.")


def _set_splits(
    db: Session, plan: CurrentPlan, tx: Transaction, items: list[TransactionSplitItem]
) -> None:
    """File the transaction under several categories instead of one."""
    if tx.type != "debit":
        raise _refuse("Only money out can be split.")
    if tx.transfer_id is not None:
        raise _refuse("A transfer has no category, so it can't be split.")
    if sum(i.amount for i in items) != abs(tx.amount):
        raise _refuse("The split amounts don't add up to the transaction's.")
    for item in items:
        _category(db, plan, item.category_id)
    tx.splits = [
        TransactionSplit(category_id=str(i.category_id), amount=i.amount, memo=i.memo)
        for i in items
    ]
    tx.is_split = True
    tx.category_id = None
    tx.categorization_source = None
    tx.category_confidence = 0


def _evaluate_nudges(db: Session, tx: Transaction) -> None:
    try:
        from app.services.nudge_engine import evaluate_transaction_nudges

        evaluate_transaction_nudges(db, tx)
        db.commit()
    except Exception:
        logger.exception("evaluate_transaction_nudges failed for tx=%s", tx.id)


def _detail(db: Session, tx: Transaction) -> TransactionDetailResponse:
    response = TransactionDetailResponse.model_validate(tx)
    other = transfers.other_half(db, tx)
    if other is not None:
        response.other_half = OtherHalf.model_validate(other)
    if tx.recurring_rule is not None:
        response.repeat = RepeatResponse.model_validate(tx.recurring_rule)
        response.repeat.only_one = recurring.is_only_one(db, tx)
    return response


def _sent_before(db: Session, plan: CurrentPlan, sent_id: UUID | None) -> Transaction | None:
    """The transaction an earlier copy of this request added. The app sends one
    again when it never heard back, so copies that overlap wait for each other."""
    if sent_id is None:
        return None
    db.execute(select(func.pg_advisory_xact_lock(func.hashtextextended(str(sent_id), 0))))
    found = (
        db.query(Transaction)
        .filter(or_(Transaction.id == str(sent_id), Transaction.transfer_id == str(sent_id)))
        .order_by(Transaction.amount)
        .first()
    )
    if found is not None and str(found.plan_id) != plan.id:
        raise _refuse("That id is taken.", status.HTTP_409_CONFLICT)
    return found


def _take_back(db: Session, plan: CurrentPlan, sent_ids: list[UUID]) -> None:
    """Undo earlier copies the user has changed since. What the bank reported
    stays, as an ordinary transaction."""
    for sent_id in sent_ids:
        tx = _sent_before(db, plan, sent_id)
        if tx is None:
            continue
        recurring.stop(db, tx)
        if tx.transfer_id is not None and not tx.recorded_half:
            transfers.unmark(db, tx)
        else:
            transfers.let_go(db, tx)
            db.delete(tx)
        db.flush()


def _set_repeat(db: Session, tx: Transaction, repeat: RepeatRequest) -> None:
    try:
        recurring.set_repeat(db, tx, repeat.frequency, repeat.ends_on, clock.today())
    except recurring.EndsTooSoon as e:
        due = f"{e.next_due.day} {e.next_due:%B %Y}"
        raise _refuse(f"It would end before the next one, on {due}.") from e


def _enqueue_embed(rule_id: str) -> None:
    """Fire-and-forget: enqueue embedding generation for a UserCategoryRule."""
    from typing import cast

    from app.worker.celery_app import CeleryTask
    from app.worker.tasks import embed_category_rule

    cast(CeleryTask, embed_category_rule).delay(rule_id)


def _upsert_narration_map(
    db: Session, plan_id: str, narration: str, category_id: str, *, backfill: bool = True
) -> None:
    """Store / update the plan's narration→category mapping.

    Writes to UserCategoryRule (Tier 1 exact-match cache) and, with
    ``backfill``, categorises uncategorised transactions whose
    cleaned_narration matches the new rule.
    """
    from app.models.user_category_rule import UserCategoryRule

    cleaned_key = clean_narration(narration)
    if not cleaned_key:
        return

    # ── UserCategoryRule (Tier 1 cache) ───────────────────────────────────────
    rule = (
        db.query(UserCategoryRule)
        .filter(
            UserCategoryRule.plan_id == plan_id,
            UserCategoryRule.cleaned_narration == cleaned_key,
        )
        .first()
    )
    if rule:
        rule.category_id = category_id
        rule.hit_count += 1
        rule.last_triggered = datetime.now(UTC)
        # Re-embed if the mapping changed (category re-assignment).
        _enqueue_embed(rule.id)
    else:
        new_rule = UserCategoryRule(
            plan_id=plan_id,
            cleaned_narration=cleaned_key,
            category_id=category_id,
        )
        db.add(new_rule)
        db.flush()  # populate new_rule.id before enqueue
        _enqueue_embed(new_rule.id)

    if not backfill:
        return

    # ── Retroactive back-fill ─────────────────────────────────────────────────
    uncategorized = (
        db.query(Transaction)
        .filter(
            Transaction.plan_id == plan_id,
            needs_category(),
        )
        .all()
    )
    for other_tx in uncategorized:
        other_key = other_tx.cleaned_narration or clean_narration(other_tx.narration)
        if other_key == cleaned_key:
            other_tx.category_id = category_id
            other_tx.categorization_source = "exact_match"
            other_tx.category_confidence = 100


# ── GET /transactions ─────────────────────────────────────────────────────────


@router.get("", response_model=TransactionListResponse)
def list_transactions(
    page: int = Query(1, ge=1),
    limit: int = Query(30, ge=1, le=100),
    account_id: UUID | None = Query(None),
    category_id: UUID | None = Query(None),
    start_date: str | None = Query(None, description="YYYY-MM-DD"),
    end_date: str | None = Query(None, description="YYYY-MM-DD"),
    to_review: bool = Query(False, description="Only money out that still needs a category"),
    type: TransactionTypeFilter = Query(TransactionTypeFilter.all),
    q: str | None = Query(None, description="Search descriptions, memos and category names"),
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> TransactionListResponse:
    query = (
        db.query(Transaction)
        .filter(Transaction.plan_id == plan.id)
        .order_by(Transaction.date.desc(), Transaction.created_at.desc())
    )

    if type != TransactionTypeFilter.all:
        query = query.filter(Transaction.type == type.value)

    if account_id:
        query = query.filter(Transaction.account_id == str(account_id))
    if category_id:
        # A split transaction is in each of its lines' categories.
        query = query.filter(
            or_(
                Transaction.category_id == str(category_id),
                Transaction.splits.any(TransactionSplit.category_id == str(category_id)),
            )
        )
    if to_review:
        query = query.join(BankAccount, BankAccount.id == Transaction.account_id).filter(
            Transaction.type == "debit", needs_category(), counts_in_plan()
        )
    # Dates are days in Lagos; end_date is inclusive.
    if start_date:
        try:
            start_day = datetime.strptime(start_date, "%Y-%m-%d").date()
            query = query.filter(Transaction.date >= clock.day_start(start_day))
        except ValueError:
            pass
    if end_date:
        try:
            end_day = datetime.strptime(end_date, "%Y-%m-%d").date()
            query = query.filter(Transaction.date < clock.day_bounds(end_day)[1])
        except ValueError:
            pass
    if q:
        search_term = f"%{q}%"
        query = query.outerjoin(Category, Transaction.category_id == Category.id).filter(
            or_(
                Transaction.narration.ilike(search_term),
                Transaction.cleaned_narration.ilike(search_term),
                Transaction.memo.ilike(search_term),
                Category.name.ilike(search_term),
            )
        )

    total = query.count()
    items = query.offset((page - 1) * limit).limit(limit).all()

    return TransactionListResponse.model_validate(
        {"items": items, "total": total, "page": page, "limit": limit}
    )


# ── GET /transactions/{id} ────────────────────────────────────────────────────

# ── GET /transactions/clusters ──────────────────────────────────────────
# Must be defined before GET /{tx_id} so FastAPI does not interpret
# the literal string ‘clusters’ as a tx_id path parameter.


@router.get("/clusters", response_model=ClustersResponse)
def list_clusters(
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> ClustersResponse:
    """Return Levenshtein-clustered merchant groups for all uncategorised transactions.

    Use this during onboarding to present a card-stack of merchant groups so the
    user can categorise hundreds of transactions in a handful of taps.
    """

    from app.schemas.transactions import ClusterItem as ClusterItemSchema
    from app.services.categorization.clustering import (  # type: ignore[attr-defined]
        build_clusters,
    )

    # Grouped in SQL, so many rows compress to their distinct narrations.
    # History, from before an account started, isn't in Review.
    waiting = (
        db.query(Transaction)
        .join(BankAccount, BankAccount.id == Transaction.account_id)
        .filter(
            Transaction.plan_id == plan.id,
            needs_category(),
            Transaction.type == "debit",
            counts_in_plan(),
        )
    )
    rows = (
        waiting.filter(Transaction.cleaned_narration.is_not(None))
        .filter(Transaction.cleaned_narration != "")
        .with_entities(
            Transaction.cleaned_narration.label("narration_key"),
            func.count().label("cnt"),
            func.sum(func.abs(Transaction.amount)).label("total"),
        )
        .group_by(Transaction.cleaned_narration)
        .all()
    )
    total_uncategorised = waiting.count()

    if not rows:
        return ClustersResponse(clusters=[], total_uncategorised=total_uncategorised)

    # 6b: in-memory Levenshtein clustering on the pre-aggregated candidates.
    raw_tuples = [(r.narration_key, r.cnt, r.total) for r in rows]
    clusters = build_clusters(raw_tuples)

    return ClustersResponse(
        clusters=[
            ClusterItemSchema(
                key=c.key,
                member_narrations=c.member_narrations,
                count=c.count,
                total_amount=c.total_amount,
            )
            for c in clusters
        ],
        total_uncategorised=total_uncategorised,
    )


# ── GET /transactions/clusters/{key} ────────────────────────────────────────


@router.get("/clusters/{cluster_key}", response_model=TransactionListResponse)
def list_cluster_transactions(
    cluster_key: str,
    page: int = Query(1, ge=1),
    limit: int = Query(30, ge=1, le=100),
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> TransactionListResponse:
    """Return paginated transactions belonging to a specific cluster.

    The server re-derives cluster membership by finding all unique
    cleaned_narrations within Levenshtein threshold of ``cluster_key``,
    then returns matching uncategorised transactions.
    """
    from sqlalchemy import text

    from app.services.categorization.clustering import find_cluster_members

    # Fetch unique uncategorised narrations to compare against cluster_key.
    unique_narrations: list[str] = [
        r[0]
        for r in db.execute(
            text("""
                SELECT DISTINCT cleaned_narration
                FROM transactions
                WHERE plan_id = :pid
                  AND category_id IS NULL AND transfer_id IS NULL AND NOT is_split
                  AND cleaned_narration IS NOT NULL
                  AND cleaned_narration <> ''
            """),
            {"pid": plan.id},
        ).fetchall()
    ]

    members = find_cluster_members(cluster_key, unique_narrations)
    if not members:
        return TransactionListResponse.model_validate(
            {"items": [], "total": 0, "page": page, "limit": limit}
        )

    query = (
        db.query(Transaction)
        .filter(
            Transaction.plan_id == plan.id,
            needs_category(),
            Transaction.cleaned_narration.in_(members),
        )
        .order_by(Transaction.date.desc(), Transaction.created_at.desc())
    )

    total = query.count()
    items = query.offset((page - 1) * limit).limit(limit).all()

    return TransactionListResponse.model_validate(
        {"items": items, "total": total, "page": page, "limit": limit}
    )


# ── POST /transactions/clusters/categorize ──────────────────────────────────


@router.post("/clusters/categorize", response_model=ClusterCategorizeResponse)
def categorize_cluster(
    body: ClusterCategorizeRequest,
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> ClusterCategorizeResponse:
    """Batch-assign a category to every uncategorised transaction in a cluster.

    The server re-derives cluster membership by finding all unique
    cleaned_narrations within Levenshtein threshold of ``cluster_key``, then
    batch-updates the matching transactions and writes a UserCategoryRule.
    """
    from sqlalchemy import text

    from app.services.categorization.clustering import find_cluster_members

    _category(db, plan, body.category_id)

    # Fetch unique uncategorised narrations to compare against cluster_key.
    unique_narrations: list[str] = [
        r[0]
        for r in db.execute(
            text("""
                SELECT DISTINCT cleaned_narration
                FROM transactions
                WHERE plan_id = :pid
                  AND category_id IS NULL AND transfer_id IS NULL AND NOT is_split
                  AND cleaned_narration IS NOT NULL
                  AND cleaned_narration <> ''
            """),
            {"pid": plan.id},
        ).fetchall()
    ]

    members = find_cluster_members(body.cluster_key, unique_narrations)
    if not members:
        return ClusterCategorizeResponse(updated_count=0)

    # Fetch and update matching transactions.
    txs = (
        db.query(Transaction)
        .filter(
            Transaction.plan_id == plan.id,
            needs_category(),
            Transaction.cleaned_narration.in_(members),
        )
        .all()
    )

    for tx in txs:
        tx.category_id = str(body.category_id)
        tx.categorization_source = "exact_match"
        tx.category_confidence = 100

    # Write UserCategoryRule for the cluster representative.
    _upsert_narration_map(db, plan.id, body.cluster_key, str(body.category_id))

    db.commit()
    _changed(db, plan)
    return ClusterCategorizeResponse(updated_count=len(txs))


# ── GET /transactions/review-queue ─────────────────────────────────────────
# Must be defined before GET /{tx_id}.


@router.get("/review-queue", response_model=ReviewQueueItem | None)
def get_review_queue(
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> ReviewQueueItem | None:
    """Return the next uncategorised transaction with top-3 category suggestions.

    Oldest first. History, from before an account started, isn't in it.
    Returns null when the queue is empty.
    """
    waiting = (
        db.query(Transaction)
        .join(BankAccount, BankAccount.id == Transaction.account_id)
        .filter(
            Transaction.plan_id == plan.id,
            needs_category(),
            Transaction.type == "debit",
            counts_in_plan(),
        )
    )
    tx = waiting.order_by(Transaction.date.asc()).first()
    if tx is None:
        return None

    remaining_count = waiting.count()

    raw_suggestions = get_category_suggestions(db, tx, limit=3)

    return ReviewQueueItem(
        transaction=tx,  # type: ignore[arg-type]
        suggestions=[
            CategorySuggestion(
                category_id=s["category_id"],
                category_name=s["category_name"],
                confidence=s["confidence"],
                source=s["source"],
            )
            for s in raw_suggestions
        ],
        remaining_count=remaining_count,
    )


# ── GET /transactions/suggest-category ──────────────────────────────────────
# Must be defined before GET /{tx_id}.

# Below this a guess is wrong too often to fill in for the user.
_SURE_ENOUGH = 75


@router.get("/suggest-category", response_model=CategorySuggestion | None)
def suggest_category(
    description: str = Query(..., min_length=2, max_length=255),
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> CategorySuggestion | None:
    """The category a description the user is typing most likely belongs to, or
    null when nothing is likely enough. Saves nothing."""
    draft = Transaction(
        plan_id=plan.id,
        narration=description,
        cleaned_narration=clean_narration(description),
        type="debit",
        amount=0,
        date=clock.now(),
    )
    found = get_category_suggestions(db, draft, limit=1)
    if not found or found[0]["confidence"] < _SURE_ENOUGH:
        return None
    return CategorySuggestion(**found[0])


@router.get("/{tx_id}", response_model=TransactionDetailResponse)
def get_transaction(
    tx_id: UUID,
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> TransactionDetailResponse:
    return _detail(db, _get_tx_or_404(db, str(tx_id), plan.id))


# ── PATCH /transactions/{id} ──────────────────────────────────────────────────


@router.patch("/{tx_id}", response_model=TransactionDetailResponse)
def patch_transaction(
    tx_id: UUID,
    body: TransactionPatchRequest,
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> TransactionDetailResponse:
    """Change what's in the request; what's left out stays. Null clears a
    category (of money in) or a memo.

    What the bank settled can't change: a statement's amount, date, direction
    and account, and the Description of anything that came from the bank.
    """
    tx = _get_tx_or_404(db, str(tx_id), plan.id)
    sent = body.model_fields_set
    new_type = body.type or tx.type
    size = abs(body.amount) if body.amount is not None else abs(tx.amount)
    signed = -size if new_type == "debit" else size
    when = body.date or tx.date
    account_id = str(body.account_id) if body.account_id else str(tx.account_id)

    money_moved = signed != tx.amount
    if money_moved or when != tx.date or account_id != str(tx.account_id):
        if tx.locked:
            raise _refuse(
                "This is on your bank's statement, so its amount, date and account can't change.",
                status.HTTP_409_CONFLICT,
            )
        if tx.source == TransactionSource.system or tx.narration == STARTING_BALANCE:
            raise _refuse("MoniMata made this one. Reconcile the account to change its balance.")
        if size == 0:
            raise _refuse("Amount cannot be zero")
        if when != tx.date:
            _not_in_the_future(when)

    if body.narration is not None and body.narration != tx.narration:
        if tx.source != TransactionSource.manual or tx.locked:
            raise _refuse("The description stays as the bank wrote it. Use the memo instead.")
        tx.narration = body.narration.strip()
        tx.cleaned_narration = clean_narration(tx.narration)

    other = transfers.other_half(db, tx)
    if other is not None:
        if new_type != tx.type:
            raise _refuse("A transfer's direction can't change. Unmark it first.")
        if body.category_id is not None:
            raise _refuse("A transfer has no category. Unmark it first.")
        if account_id == str(other.account_id):
            raise _refuse("A transfer needs two different accounts.")
        if money_moved and not other.recorded_half:
            raise _refuse("Both halves of a transfer are the same amount. Unmark it first.")
        if other.recorded_half:
            other.amount = -signed
            other.date = when

    if account_id != str(tx.account_id):
        assert body.account_id is not None
        tx.account = _open_account(db, plan, body.account_id)
    if new_type != tx.type and tx.is_split:
        tx.splits.clear()
        tx.is_split = False
    else:
        resize_splits(tx, size - abs(tx.amount))
    tx.type = new_type
    tx.amount = signed
    tx.date = when

    if "memo" in sent:
        tx.memo = (body.memo or "").strip() or None

    filed = False
    if body.splits:
        _set_splits(db, plan, tx, body.splits)
    elif "category_id" in sent:
        if body.category_id is not None:
            category = _category(db, plan, body.category_id)
            filed = str(tx.category_id) != str(category.id)
            tx.splits.clear()
            tx.is_split = False
            tx.category_id = category.id
            tx.categorization_source = "manual"
            tx.category_confidence = 100
            if filed:
                _upsert_narration_map(db, plan.id, tx.narration, category.id)
        elif new_type == "credit":
            tx.category_id = None
            tx.categorization_source = None
            tx.category_confidence = 0
        elif tx.category_id is not None:
            raise _refuse("Money out needs a category once it has one.")
        else:
            tx.splits.clear()
            tx.is_split = False

    tx.updated_at = datetime.now(UTC)
    db.commit()
    db.refresh(tx)
    if filed and tx.type == "debit":
        _evaluate_nudges(db, tx)
    _changed(db, plan)
    return _detail(db, tx)


# ── POST /transactions/{id}/confirm-category ─────────────────────────────────


@router.post("/{tx_id}/confirm-category", response_model=TransactionResponse)
def confirm_category(
    tx_id: UUID,
    body: ConfirmCategoryRequest,
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> Transaction:
    """Confirm or override a category suggestion for a transaction.

    Upserts a UserCategoryRule so future transactions with the same
    cleaned_narration are categorised immediately at Tier 1.
    """
    tx = _get_tx_or_404(db, str(tx_id), plan.id)

    # Credits can be confirmed without a category (they feed TBB).
    if tx.type == "credit" and body.category_id is None:
        return tx

    # Debits must always have a category.
    if body.category_id is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="A category is required for debit transactions",
        )

    if tx.transfer_id is not None:
        raise _refuse("A transfer has no category. Unmark it first.")
    new_category_id = str(_category(db, plan, body.category_id).id)

    tx.splits.clear()
    tx.is_split = False
    tx.category_id = new_category_id
    tx.categorization_source = "manual"
    tx.category_confidence = 100
    tx.updated_at = datetime.now(UTC)

    # Upsert Tier 1 cache so the same narration is auto-matched next time.
    _upsert_narration_map(db, plan.id, tx.narration, new_category_id)

    db.commit()
    db.refresh(tx)
    _changed(db, plan)
    return tx


# ── Splits ────────────────────────────────────────────────────────────────────


@router.post("/{tx_id}/split", response_model=TransactionDetailResponse)
def split_transaction(
    tx_id: UUID,
    body: TransactionSplitRequest,
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> TransactionDetailResponse:
    """File money out under two or more categories. The lines' amounts add up
    to the transaction's, and replace any lines or category it had."""
    tx = _get_tx_or_404(db, str(tx_id), plan.id)
    _set_splits(db, plan, tx, body.splits)
    tx.updated_at = datetime.now(UTC)
    db.commit()
    db.refresh(tx)
    _changed(db, plan)
    return _detail(db, tx)


@router.delete("/{tx_id}/split", response_model=TransactionDetailResponse)
def remove_split(
    tx_id: UUID,
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> TransactionDetailResponse:
    """Remove the lines, leaving the transaction without a category."""
    tx = _get_tx_or_404(db, str(tx_id), plan.id)
    if not tx.is_split:
        raise _refuse("Transaction is not split")
    tx.splits.clear()
    tx.is_split = False
    tx.updated_at = datetime.now(UTC)
    db.commit()
    db.refresh(tx)
    _changed(db, plan)
    return _detail(db, tx)


# ── Transfers ─────────────────────────────────────────────────────────────────


@router.post(
    "/transfers", response_model=TransactionDetailResponse, status_code=status.HTTP_201_CREATED
)
def create_transfer(
    body: TransferCreateRequest,
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> TransactionDetailResponse:
    """Record money the user moved between two accounts. Returns the half that
    left. With no ``to_account_id`` it was withdrawn to cash."""
    if (sent := _sent_before(db, plan, body.id)) is not None:
        return _detail(db, sent)
    _take_back(db, plan, body.replaces)
    _not_in_the_future(body.date)
    source = _open_account(db, plan, body.from_account_id)
    target = (
        _open_account(db, plan, body.to_account_id)
        if body.to_account_id
        else transfers.cash_account(db, plan.id, plan.currency, body.date)
    )
    if source.id == target.id:
        raise _refuse("Choose two different accounts.")
    tx = transfers.add(
        db,
        source,
        target,
        amount=body.amount,
        when=body.date,
        memo=(body.memo or "").strip() or None,
        user_id=plan.user_id,
        transfer_id=str(body.id) if body.id else None,
    )
    if body.repeat:
        _set_repeat(db, tx, body.repeat)
    db.commit()
    db.refresh(tx)
    _changed(db, plan)
    return _detail(db, tx)


@router.get("/{tx_id}/transfer/matches", response_model=list[TransactionResponse])
def transfer_matches(
    tx_id: UUID,
    account_id: UUID | None = Query(None, description="Only in this account"),
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> list[Transaction]:
    """Transactions in other accounts that could be this one's other half: the
    same amount the other way, within a day. Nearest first."""
    tx = _get_tx_or_404(db, str(tx_id), plan.id)
    return transfers.matches(
        db,
        plan.id,
        amount=-tx.amount,
        when=tx.date,
        account_id=str(account_id) if account_id else None,
        not_account_id=str(tx.account_id),
    )


@router.post("/{tx_id}/transfer", response_model=TransactionDetailResponse)
def mark_transfer(
    tx_id: UUID,
    body: TransferMarkRequest,
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> TransactionDetailResponse:
    """Mark a transaction as half of a Transfer with another account.

    Links the matching transaction there, or records that half when there's
    none. When several match, ``match_id`` or ``record`` says which it is.
    With no ``account_id`` it's the cash account, added if there isn't one.
    """
    tx = _get_tx_or_404(db, str(tx_id), plan.id)
    if tx.transfer_id is not None:
        raise _refuse("This is already a transfer.", status.HTTP_409_CONFLICT)
    if tx.source == TransactionSource.system or tx.narration == STARTING_BALANCE:
        raise _refuse("MoniMata made this one, so it can't be a transfer.")
    account = (
        _open_account(db, plan, body.account_id)
        if body.account_id
        # History stays history: a new cash account only starts back then when
        # the money left an account that had started.
        else transfers.cash_account(
            db, plan.id, plan.currency, tx.date if tx.counts else clock.now()
        )
    )
    if account.id == str(tx.account_id):
        raise _refuse("Choose another account.")

    found = transfers.matches(db, plan.id, amount=-tx.amount, when=tx.date, account_id=account.id)
    match: Transaction | None = None
    if body.match_id is not None:
        match = next((t for t in found if t.id == str(body.match_id)), None)
        if match is None:
            raise _refuse("That transaction isn't the other half of this one.")
    elif not body.record and found:
        if len(found) > 1:
            raise _refuse(
                "More than one transaction could be the other half.", status.HTTP_409_CONFLICT
            )
        match = found[0]
    transfers.mark(db, tx, account, match, plan.user_id)
    db.commit()
    db.refresh(tx)
    _changed(db, plan)
    return _detail(db, tx)


@router.delete("/{tx_id}/transfer", response_model=TransactionDetailResponse)
def unmark_transfer(
    tx_id: UUID,
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> TransactionDetailResponse:
    """Undo a Transfer. A half MoniMata recorded goes, even if it's this one,
    so the transaction returned is one that's left."""
    tx = _get_tx_or_404(db, str(tx_id), plan.id)
    if tx.transfer_id is None:
        raise _refuse("This isn't a transfer.")
    left = transfers.unmark(db, tx)
    db.commit()
    db.refresh(left)
    _changed(db, plan)
    return _detail(db, left)


# ── POST /transactions/manual ─────────────────────────────────────────────────


@router.post(
    "/manual", response_model=TransactionDetailResponse, status_code=status.HTTP_201_CREATED
)
def create_manual_transaction(
    body: ManualTransactionRequest,
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> TransactionDetailResponse:
    """Add a transaction the user entered. Only the account and amount are
    needed: money out without a category waits in Review."""
    if (sent := _sent_before(db, plan, body.id)) is not None:
        return _detail(db, sent)
    _take_back(db, plan, body.replaces)
    _not_in_the_future(body.date)
    account = _open_account(db, plan, body.account_id)
    category = _category(db, plan, body.category_id) if body.category_id else None
    narration = body.narration.strip()

    tx = Transaction(
        plan_id=plan.id,
        created_by=plan.user_id,
        account_id=account.id,
        date=body.date,
        amount=-abs(body.amount) if body.type == "debit" else abs(body.amount),
        narration=narration,
        cleaned_narration=clean_narration(narration),
        type=body.type,
        category_id=category.id if category else None,
        categorization_source="manual" if category else None,
        category_confidence=100 if category else 0,
        memo=(body.memo or "").strip() or None,
        source=TransactionSource.manual,
    )
    if body.id:
        tx.id = str(body.id)
    db.add(tx)
    if body.splits:
        _set_splits(db, plan, tx, body.splits)
    elif category is not None:
        _upsert_narration_map(db, plan.id, narration, category.id, backfill=False)
    if body.repeat:
        db.flush()
        _set_repeat(db, tx, body.repeat)
    db.commit()
    db.refresh(tx)

    if tx.category_id:
        _evaluate_nudges(db, tx)
    _changed(db, plan)
    return _detail(db, tx)


# ── Repeats ───────────────────────────────────────────────────────────────────


@router.put("/{tx_id}/repeat", response_model=TransactionDetailResponse)
def set_repeat(
    tx_id: UUID,
    body: RepeatRequest,
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> TransactionDetailResponse:
    """Make a transaction repeat, or change how often its repeat comes and when
    it ends. One due today is added at once."""
    tx = _get_tx_or_404(db, str(tx_id), plan.id)
    if tx.source == TransactionSource.system or tx.narration == STARTING_BALANCE:
        raise _refuse("MoniMata made this one, so it can't repeat.")
    if tx.account.closed_at is not None:
        raise _refuse("That account is closed. Reopen it first.")
    _set_repeat(db, tx, body)
    db.commit()
    db.refresh(tx)
    _changed(db, plan)
    return _detail(db, tx)


@router.delete("/{tx_id}/repeat", response_model=TransactionDetailResponse)
def stop_repeat(
    tx_id: UUID,
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> TransactionDetailResponse:
    """Stop a repeat. The transactions it added stay."""
    tx = _get_tx_or_404(db, str(tx_id), plan.id)
    recurring.stop(db, tx)
    db.commit()
    db.refresh(tx)
    _changed(db, plan)
    return _detail(db, tx)


# ── DELETE /transactions/{id} ─────────────────────────────────────────────────


@router.delete("/{tx_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_transaction(
    tx_id: UUID,
    stop_repeat: bool = Query(False, description="Also stop the repeat it's part of"),
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> None:
    """Delete a transaction. A repeat it's part of goes on unless ``stop_repeat``,
    while it has another transaction to copy. A Transfer's other half goes too
    when MoniMata recorded it; one from the bank stays."""
    tx = _get_tx_or_404(db, str(tx_id), plan.id)
    if stop_repeat:
        recurring.stop(db, tx)
    transfers.let_go(db, tx)
    db.delete(tx)
    db.commit()
    _changed(db, plan)
