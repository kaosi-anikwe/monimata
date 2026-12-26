# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

"""
Send yourself a push, through the same code as a real one (docs/NUDGE_TESTING.md).

    python -m scripts.send_test_update <username> [kind]

kind: transaction (default), statement, receipt_failed. ``transaction`` pushes
the user's latest one again, as it's filed now; give its id after the kind for
another. The others also add a row to the Nudges page's Updates tab. In the
local Docker setup:
podman exec monimata-api_api_1 uv run python -m scripts.send_test_update <username>
"""

from __future__ import annotations

import sys


def main(username: str, kind: str, tx_id: str | None) -> None:
    from app.core.database import SessionLocal
    from app.models.plan import PlanMember
    from app.models.transaction import Transaction
    from app.models.user import User
    from app.services import nudge_engine, transaction_push
    from app.services.push_service import push_to_user
    from app.services.statements import ImportResult

    db = SessionLocal()
    try:
        user = db.query(User).filter(User.username == username).one()
        member = db.query(PlanMember).filter(PlanMember.user_id == user.id).first()
        if member is None:
            sys.exit(f"{username} has no plan")
        plan_id = str(member.plan_id)
        if kind == "transaction":
            theirs = db.query(Transaction).filter(Transaction.plan_id == plan_id)
            if tx_id is not None:
                theirs = theirs.filter(Transaction.id == tx_id)
            tx = theirs.order_by(Transaction.created_at.desc()).first()
            if tx is None:
                sys.exit(f"{username} has no such transaction")
            push = transaction_push.push_for(db, user, tx)
            push_to_user(db, user, push)
            db.commit()
            print(f"{push.title}: {push.body}")
            return
        if kind == "statement":
            update = nudge_engine.send_statement_processed_push(
                db,
                user,
                "Test Bank",
                ImportResult(added=12, matched=3),
                plan_id=plan_id,
                account_id="",
            )
        elif kind == "receipt_failed":
            update = nudge_engine.send_shared_file_failed_push(db, user, "unreadable")
        else:
            sys.exit(f"Unknown kind {kind!r}")
        print(f"{update.title}: {update.message} (pushed: {update.delivered_at is not None})")
    finally:
        db.close()


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    main(
        sys.argv[1],
        sys.argv[2] if len(sys.argv) > 2 else "transaction",
        sys.argv[3] if len(sys.argv) > 3 else None,
    )
