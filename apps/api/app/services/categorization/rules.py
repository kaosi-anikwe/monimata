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

"""The user's rules: which Category they choose for a Merchant.

A rule is worked out from the choices that stand now, so correcting or undoing
one corrects the rule. While every choice agrees, the rule files the Merchant's
next Transaction without asking. Once they differ, or one was split, the latest
is only a Prediction.
"""

from __future__ import annotations

import logging
from collections.abc import Iterable

from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.models.transaction import Transaction
from app.models.user_category_rule import UserCategoryRule

logger = logging.getLogger(__name__)


def refresh_rules(db: Session, plan_id: str, merchants: Iterable[str | None]) -> None:
    """Work out these Merchants' rules again, after a choice changed. Flushes."""
    wanted = {m for m in merchants if m}
    if not wanted:
        return
    db.flush()
    choices: dict[str, list[tuple[str | None, bool]]] = {m: [] for m in wanted}
    for merchant, category_id, is_split in (
        db.query(Transaction.merchant, Transaction.category_id, Transaction.is_split)
        .filter(
            Transaction.plan_id == plan_id,
            Transaction.merchant.in_(wanted),
            Transaction.type == "debit",
            Transaction.confirmed_at.is_not(None),
            or_(Transaction.category_id.is_not(None), Transaction.is_split),
        )
        .order_by(Transaction.confirmed_at.desc(), Transaction.date.desc())
    ):
        choices[merchant].append((category_id, is_split))
    rules = {
        r.merchant: r
        for r in db.query(UserCategoryRule).filter(
            UserCategoryRule.plan_id == plan_id, UserCategoryRule.merchant.in_(wanted)
        )
    }
    added: list[UserCategoryRule] = []
    for merchant, made in choices.items():
        chosen = [category_id for category_id, is_split in made if category_id and not is_split]
        rule = rules.get(merchant)
        if not chosen:
            if rule is not None:
                db.delete(rule)
            continue
        if rule is None:
            rule = UserCategoryRule(plan_id=plan_id, merchant=merchant)
            db.add(rule)
            added.append(rule)
        rule.category_id = chosen[0]
        rule.agreed = len(set(chosen)) == 1 and len(chosen) == len(made)
    db.flush()
    for rule in added:
        _embed(rule.id)


def refresh_unsettled(db: Session, plan_id: str) -> None:
    """After two Categories became one, choices that differed may agree."""
    refresh_rules(
        db,
        plan_id,
        [
            merchant
            for (merchant,) in db.query(UserCategoryRule.merchant).filter(
                UserCategoryRule.plan_id == plan_id, UserCategoryRule.agreed.is_(False)
            )
        ],
    )


def _embed(rule_id: str) -> None:
    """Have the worker embed the Merchant's name, once this is committed."""
    from typing import cast

    from app.worker.celery_app import CeleryTask
    from app.worker.tasks import embed_category_rule

    try:
        cast(CeleryTask, embed_category_rule).apply_async((rule_id,), countdown=5)
    except Exception:
        logger.exception("refresh_rules: failed to enqueue embed_category_rule")
