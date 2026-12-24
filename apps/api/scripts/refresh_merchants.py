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

"""Work out every Transaction's Merchant again, when how it's read has changed.

``Transaction.merchant`` is read from the Description, the merchant list and
the banks' cleaners. A new name in the list ("kfc" → KFC) has to reach the
Transactions already here, or the user's rule for the Merchant would miss them.
start.sh runs this after the migrations; it does nothing when none of those
files changed since the last run.

Usage:
    python -m scripts.refresh_merchants [--force]
"""

from __future__ import annotations

import hashlib
import sys
from pathlib import Path

from sqlalchemy.orm import Session, joinedload

import app.models  # noqa: F401
from app.core.database import SessionLocal
from app.core.redis_client import get_redis
from app.models.transaction import Transaction
from app.models.user_category_rule import UserCategoryRule
from app.services import categorization, ingestion
from app.services.categorization.merchants import merchant_key
from app.services.categorization.rules import refresh_rules

DONE = "merchants:read_by"
BATCH = 1000


def read_by() -> str:
    """A fingerprint of everything ``merchant_key`` reads."""
    folder = Path(categorization.__file__).parent
    files = [folder / "merchants.py", folder / "global_merchants.json"]
    files += sorted(Path(ingestion.__file__).parent.rglob("*.py"))
    digest = hashlib.sha256()
    for file in files:
        digest.update(file.read_bytes())
    return digest.hexdigest()


def refresh(db: Session) -> int:
    """Returns how many Transactions changed. Commits."""
    changed = 0
    # A rule left under a Merchant no Transaction has any more goes too.
    stale: dict[str, set[str | None]] = {}
    for plan_id, merchant in db.query(UserCategoryRule.plan_id, UserCategoryRule.merchant):
        stale.setdefault(str(plan_id), set()).add(merchant)
    last = "00000000-0000-0000-0000-000000000000"
    while True:
        batch = (
            db.query(Transaction)
            .options(joinedload(Transaction.account))
            .filter(Transaction.id > last)
            .order_by(Transaction.id)
            .limit(BATCH)
            .all()
        )
        if not batch:
            break
        last = str(batch[-1].id)
        values = []
        for tx in batch:
            merchant = merchant_key(tx)
            if merchant != tx.merchant:
                stale.setdefault(str(tx.plan_id), set()).update((merchant, tx.merchant))
                # As it was: the user didn't change it.
                values.append({"id": tx.id, "merchant": merchant, "updated_at": tx.updated_at})
        if values:
            db.bulk_update_mappings(Transaction, values)  # type: ignore[arg-type]
            changed += len(values)
        db.commit()
        db.expunge_all()
    for plan_id, merchants in stale.items():
        refresh_rules(db, plan_id, merchants)
        db.commit()
    return changed


def main() -> None:
    now = read_by()
    redis = get_redis()
    if "--force" not in sys.argv and redis.get(DONE) == now:
        return
    with SessionLocal() as db:
        print(f"refresh_merchants: {refresh(db)} transactions changed")
    redis.set(DONE, now)


if __name__ == "__main__":
    main()
