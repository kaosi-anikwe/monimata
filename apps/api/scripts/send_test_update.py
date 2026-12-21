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
Send yourself an update, through the same code as a real one: a row in the
Nudges page's Updates tab and a push to your phones (docs/NUDGE_TESTING.md).

    python -m scripts.send_test_update <username> [kind]

kind: bank_alert (default), statement, receipt_failed. In the local Docker
setup: podman exec monimata-api_api_1 uv run python -m scripts.send_test_update <username>
"""

from __future__ import annotations

import sys
import uuid


def main(username: str, kind: str) -> None:
    from app.core.database import SessionLocal
    from app.models.plan import PlanMember
    from app.models.user import User
    from app.services import nudge_engine

    db = SessionLocal()
    try:
        user = db.query(User).filter(User.username == username).one()
        member = db.query(PlanMember).filter(PlanMember.user_id == user.id).first()
        plan_id = member.plan_id if member else None
        if kind == "bank_alert":
            if plan_id is None:
                sys.exit(f"{username} has no plan")
            update = nudge_engine.send_transaction_received_push(
                db,
                user,
                plan_id=plan_id,
                transaction_id=str(uuid.uuid4()),
                amount=-12_500_000,
                transaction_type="debit",
                narration="POS TEST MERCHANT",
                balance=250_000_000,
                bank_name="Test Bank",
            )
        elif kind == "statement":
            update = nudge_engine.send_statement_processed_push(
                db, user, "Test Bank", imported=12, updated=3, plan_id=plan_id
            )
        elif kind == "receipt_failed":
            update = nudge_engine.send_receipt_failed_push(
                db, user, reason="parse_failed", bank_name="Test Bank", plan_id=plan_id
            )
        else:
            sys.exit(f"Unknown kind {kind!r}")
        print(f"{update.title}: {update.message} (pushed: {update.delivered_at is not None})")
    finally:
        db.close()


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else "bank_alert")
