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
Review router — what waits for the user, each answer they can give, and
undoing one.

An answer changes only what still waits for one, in Review or in history, so one
sent twice, or after another member's, does nothing.
"""

from __future__ import annotations

from collections.abc import Iterable
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import CurrentPlan, CurrentUser, get_current_plan, get_plan_of_member
from app.models.bank_account import BankAccount
from app.models.category import Category
from app.models.review_undo import ReviewUndo
from app.models.transaction import Transaction
from app.schemas.errors import ErrorDetail
from app.schemas.review import (
    CategoryToAdd,
    PushConfirm,
    ReviewCard,
    ReviewCategorise,
    ReviewCategory,
    ReviewConfirm,
    ReviewCount,
    ReviewDone,
    ReviewDuplicate,
    ReviewGroup,
    ReviewOne,
    ReviewResponse,
    ReviewTransfer,
)
from app.schemas.streak import StreakResponse
from app.schemas.transactions import TransactionResponse
from app.services import review, transfers
from app.services.categorization.kinds import KINDS
from app.services.held_alerts import held_groups
from app.services.nudge_engine import evaluate_filed
from app.services.passes import ConfirmPass
from app.services.review_nudge import reviewed
from app.services.review_undo import ChangedSince, Undoable, undo
from app.ws_manager import notify_plan

router = APIRouter()
pushes_router = APIRouter()

CONFLICT: dict[int | str, dict[str, object]] = {status.HTTP_409_CONFLICT: {"model": ErrorDetail}}


# ── Helpers ───────────────────────────────────────────────────────────────────


def _offer(offer: review.Offer) -> dict[str, object]:
    add = offer.add
    return {
        "category": ReviewCategory.model_validate(offer.category) if offer.category else None,
        "suggestions": [ReviewCategory.model_validate(c) for c in offer.suggestions],
        "add": CategoryToAdd(kind=add, name=KINDS[add].name, emoji=KINDS[add].emoji)
        if add
        else None,
    }


def _tx(tx: Transaction) -> TransactionResponse:
    return TransactionResponse.model_validate(tx)


def _waiting(db: Session, plan: CurrentPlan, tx_id: UUID) -> Transaction:
    tx = review.unanswered(db, plan.id).filter(Transaction.id == str(tx_id)).first()
    if tx is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail="This has already been reviewed."
        )
    return tx


def _done(
    db: Session,
    plan: CurrentPlan,
    change: Undoable,
    txs: Iterable[Transaction],
    category: Category | None = None,
) -> ReviewDone:
    """Commit, and tell the plan's members' phones. Sorting history isn't
    keeping up with Review, so it does nothing for the Streak."""
    changed = list(txs)
    undo_id = change.save()
    past = review.only_history(changed)
    streak = reviewed(db, plan.user_id) if undo_id is not None and not past else None
    filed = evaluate_filed(db, changed) if not past else False
    db.commit()
    if undo_id is not None:
        names = ["transactions", "budget", "accounts"]
        notify_plan(db, plan.id, [*names, "nudges"] if filed else names)
    return ReviewDone(
        undo_id=UUID(undo_id) if undo_id else None,
        changed=len(changed),
        category=ReviewCategory.model_validate(category) if category else None,
        streak=StreakResponse.model_validate(streak) if streak else None,
    )


# ── Reading ───────────────────────────────────────────────────────────────────


def _response(found: review.Review, held: int = 0) -> ReviewResponse:
    return ReviewResponse(
        count=found.total,
        held=held,
        groups=[
            ReviewGroup.model_validate(
                {
                    **_offer(group.offer),
                    "name": group.transactions[0].display_name,
                    "total": sum(abs(t.amount) for t in group.transactions),
                    "transactions": [_tx(t) for t in group.transactions],
                }
            )
            for group in found.groups
        ],
        cards=[
            ReviewCard.model_validate(
                {
                    **_offer(card.offer),
                    "ask": card.ask,
                    "transaction": _tx(card.transaction),
                    "halves": [_tx(t) for t in card.halves],
                    "to_account_id": card.to_account.id if card.to_account else None,
                    "duplicate_of": _tx(card.duplicate_of) if card.duplicate_of else None,
                }
            )
            for card in found.cards
        ],
    )


@router.get("", response_model=ReviewResponse)
def get_review(
    plan: CurrentPlan = Depends(get_current_plan), db: Session = Depends(get_db)
) -> ReviewResponse:
    """What waits for the user: groups to confirm together, then cards for the
    rest, newest first. At most 50 cards; ask again once they're answered."""
    return _response(review.read(db, plan.id), held_groups(db, plan.user_id))


@router.get("/history", response_model=ReviewResponse)
def get_history(
    plan: CurrentPlan = Depends(get_current_plan), db: Session = Depends(get_db)
) -> ReviewResponse:
    """What's left to sort from before the accounts started, for Reports: a
    group for each Merchant, those with the most spent first, and cards for
    possible Transfers and duplicates. At most 50 of each. It takes the same
    answers as Review, which change nothing in the Plan."""
    return _response(review.read_history(db, plan.id))


@router.get("/history/count", response_model=ReviewCount)
def count_history(
    plan: CurrentPlan = Depends(get_current_plan), db: Session = Depends(get_db)
) -> ReviewCount:
    return ReviewCount(count=review.history(db, plan.id).count())


@router.get("/count", response_model=ReviewCount)
def count_review(
    plan: CurrentPlan = Depends(get_current_plan), db: Session = Depends(get_db)
) -> ReviewCount:
    return ReviewCount(count=review.waiting(db, plan.id).count())


# ── Answers ───────────────────────────────────────────────────────────────────


@router.post("/confirm", response_model=ReviewDone)
def confirm(
    body: ReviewConfirm,
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> ReviewDone:
    """Their Predictions are right. Money in without one is Income. Money out
    without one is left."""
    change = Undoable(db, plan.id, plan.user_id)
    done = review.confirm(db, change, plan.id, map(str, body.transaction_ids))
    return _done(db, plan, change, done)


@router.post("/categorise", response_model=ReviewDone)
def categorise(
    body: ReviewCategorise,
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> ReviewDone:
    """They belong in this Category. With ``add``, the Plan gets the Category
    first, and others waiting for it are predicted. With neither, they're
    Income: money in only."""
    change = Undoable(db, plan.id, plan.user_id)
    category: Category | None = None
    if body.add is not None:
        category = review.add_kind(db, change, plan.id, body.add)
    elif body.category_id is not None:
        category = (
            db.query(Category)
            .filter(Category.id == str(body.category_id), Category.plan_id == plan.id)
            .first()
        )
        if category is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="Category not found"
            )
    done = review.categorise(
        db,
        change,
        plan.id,
        map(str, body.transaction_ids),
        str(category.id) if category else None,
    )
    if body.add is not None:
        review.predict_all(
            db, plan.id, change, for_history=done if review.only_history(done) else None
        )
    return _done(db, plan, change, done, category)


@router.post("/others", response_model=ReviewDone)
def file_others(
    body: ReviewOne,
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> ReviewDone:
    """File the same Merchant's others in Review like this Transaction."""
    tx = (
        db.query(Transaction)
        .filter(Transaction.id == str(body.transaction_id), Transaction.plan_id == plan.id)
        .first()
    )
    if tx is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Transaction not found")
    change = Undoable(db, plan.id, plan.user_id)
    ids = [str(t.id) for t in review.others_like(db, tx)]
    category_id = str(tx.category_id) if tx.category_id else None
    done = review.categorise(db, change, plan.id, ids, category_id)
    return _done(db, plan, change, done, tx.category)


@router.post("/transfer", response_model=ReviewDone, responses=CONFLICT)
def is_transfer(
    body: ReviewTransfer,
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> ReviewDone:
    """It's half of a Transfer: with ``match_id``, or to ``account_id``, where
    MoniMata records the other half."""
    tx = _waiting(db, plan, body.transaction_id)
    match: Transaction | None = None
    if body.match_id is not None:
        halves = transfers.possible_halves(db, plan.id, [tx]).get(str(tx.id), [])
        match = next((h for h in halves if str(h.id) == str(body.match_id)), None)
        if match is None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="That transaction can't be the other half any more.",
            )
        account = match.account
    else:
        found = (
            db.query(BankAccount)
            .filter(
                BankAccount.id == str(body.account_id),
                BankAccount.plan_id == plan.id,
                BankAccount.closed_at.is_(None),
                BankAccount.id != tx.account_id,
            )
            .first()
        )
        if found is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="Choose another account."
            )
        account = found
    change = Undoable(db, plan.id, plan.user_id)
    review.is_transfer(db, change, tx, match, account, plan.user_id)
    return _done(db, plan, change, [tx])


@router.post("/not-transfer", response_model=ReviewDone, responses=CONFLICT)
def not_a_transfer(
    body: ReviewOne,
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> ReviewDone:
    """It isn't a Transfer. It stays in Review, now asking for its Category."""
    tx = _waiting(db, plan, body.transaction_id)
    change = Undoable(db, plan.id, plan.user_id)
    review.not_a_transfer(db, change, tx)
    return _done(db, plan, change, [tx])


@router.post("/duplicate", response_model=ReviewDone, responses=CONFLICT)
def answer_duplicate(
    body: ReviewDuplicate,
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> ReviewDone:
    """``same``: the two are one payment, and the bank's record stays with what
    the user said about either. Otherwise both happened."""
    tx = _waiting(db, plan, body.transaction_id)
    other = (
        db.query(Transaction).filter(Transaction.id == str(tx.possible_duplicate_of)).first()
        if tx.possible_duplicate_of
        else None
    )
    if other is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail="This has already been reviewed."
        )
    change = Undoable(db, plan.id, plan.user_id)
    if body.same:
        tx = review.same_one(db, change, tx, other)
    else:
        review.two_different(db, change, tx)
    return _done(db, plan, change, [tx])


# ── From a push ───────────────────────────────────────────────────────────────


@pushes_router.post(
    "/confirm",
    status_code=status.HTTP_204_NO_CONTENT,
    responses={
        status.HTTP_401_UNAUTHORIZED: {"model": ErrorDetail},
        status.HTTP_404_NOT_FOUND: {"model": ErrorDetail},
    },
)
def confirm_from_push(body: PushConfirm, db: Session = Depends(get_db)) -> None:
    """An iPhone's Confirm button, which works with the app closed: the pass in
    the push stands in for a sign-in. The app itself doesn't call this."""
    allowed = ConfirmPass.read(body.confirm_pass)
    if allowed is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="This can't be confirmed from here."
        )
    # They may have left the Plan since, or their subscription ended.
    seat = get_plan_of_member(UUID(allowed.plan_id), CurrentUser(id=allowed.user_id), db)
    plan = get_current_plan(seat, db)
    categorise(
        ReviewCategorise(
            transaction_ids=[UUID(allowed.transaction_id)],
            category_id=UUID(allowed.category_id),
        ),
        plan,
        db,
    )


# ── Undo ──────────────────────────────────────────────────────────────────────


@router.post(
    "/undo/{undo_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    responses={**CONFLICT, status.HTTP_404_NOT_FOUND: {"model": ErrorDetail}},
)
def undo_answer(
    undo_id: UUID,
    plan: CurrentPlan = Depends(get_current_plan),
    db: Session = Depends(get_db),
) -> None:
    """Put back what an answer changed. 409 when it has changed since."""
    saved = (
        db.query(ReviewUndo)
        .filter(
            ReviewUndo.id == str(undo_id),
            ReviewUndo.plan_id == plan.id,
            ReviewUndo.user_id == plan.user_id,
        )
        .with_for_update()
        .first()
    )
    if saved is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="There's nothing to undo."
        )
    try:
        undo(db, saved)
    except ChangedSince:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This has changed since, so it can't be undone.",
        ) from None
    db.commit()
    notify_plan(db, plan.id, ["transactions", "budget", "accounts"])
