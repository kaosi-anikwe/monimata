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
Recurring transactions: turn due RecurringRule rows into transactions.

Runs daily from Celery beat (``generate_recurring_transactions``) and, for a
single rule, right after the rule is created or edited, so an occurrence due
today appears at once. Generation is idempotent: each occurrence advances the
rule's ``next_due``, so running it twice on the same day creates nothing new.
"""

from __future__ import annotations

import calendar
import json
import logging
from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from dateutil.relativedelta import relativedelta
from sqlalchemy.orm import Session

from app.models.bank_account import BankAccount
from app.models.recurring_rule import RecurringRule
from app.models.transaction import Transaction, TransactionSource

# Registers the Transaction listeners that keep budget activity in step; the
# transactions created here rely on them.
from app.services import budget_events as _budget_events  # noqa: F401
from app.services.categorization import clean_narration

logger = logging.getLogger(__name__)

# Rules fall due by the calendar in Nigeria, where the users are.
LAGOS = ZoneInfo("Africa/Lagos")


def today_in_lagos() -> date:
    return datetime.now(LAGOS).date()


def advance_next_due(rule: RecurringRule, from_date: date) -> date:
    """Return the occurrence after ``from_date`` according to the rule's frequency."""
    n = rule.interval or 1
    if rule.frequency == "daily":
        return from_date + timedelta(days=n)
    if rule.frequency in ("weekly", "biweekly"):
        weeks = (1 if rule.frequency == "weekly" else 2) * n
        return from_date + timedelta(weeks=weeks)
    if rule.frequency == "monthly":
        next_d = from_date + relativedelta(months=n)
        if rule.day_of_month is not None:
            last_day = calendar.monthrange(next_d.year, next_d.month)[1]
            day = last_day if rule.day_of_month == 0 else min(rule.day_of_month, last_day)
            next_d = next_d.replace(day=day)
        return next_d
    if rule.frequency == "yearly":
        return from_date + relativedelta(years=n)
    # custom: interval counts days
    return from_date + timedelta(days=n)


def generate_for_rule(db: Session, rule: RecurringRule, today: date) -> int:
    """Create a transaction for every occurrence of ``rule`` due on or before ``today``.

    Advances ``next_due`` past ``today`` and deactivates the rule once it passes
    ``ends_on``. Budget activity follows from the Transaction listeners; the
    account balance moves here, as it does for a manual transaction. Flushes but
    does not commit. Returns the number of transactions created.
    """
    if not rule.is_active:
        return 0

    tmpl = rule.template
    if isinstance(tmpl, str):
        tmpl = json.loads(tmpl)
    narration = tmpl.get("narration") or "Recurring"
    account = db.get(BankAccount, tmpl["account_id"])

    created = 0
    due = rule.next_due
    while due <= today:
        if rule.ends_on and due > rule.ends_on:
            rule.is_active = False
            break
        amount = int(tmpl["amount"])
        db.add(
            Transaction(
                user_id=rule.user_id,
                account_id=tmpl["account_id"],
                date=datetime.combine(due, time(), tzinfo=UTC),
                amount=amount,
                narration=narration,
                cleaned_narration=clean_narration(narration),
                type=tmpl.get("type", "debit"),
                category_id=tmpl.get("category_id"),
                memo=tmpl.get("memo"),
                source=TransactionSource.manual,
                recurrence_id=str(rule.id),
            )
        )
        if account is not None:
            account.balance += amount
        created += 1
        due = advance_next_due(rule, due)

    if rule.ends_on and due > rule.ends_on:
        rule.is_active = False
    rule.next_due = due
    db.flush()
    return created


def generate_due_transactions(db: Session, today: date | None = None) -> int:
    """Generate due occurrences for every active rule. Commits per rule.

    A rule that fails (for example, its account was deleted) is rolled back and
    logged without stopping the others.
    """
    today = today or today_in_lagos()
    rule_ids = [
        rid
        for (rid,) in db.query(RecurringRule.id)
        .filter(RecurringRule.is_active.is_(True), RecurringRule.next_due <= today)
        .all()
    ]
    total = 0
    for rule_id in rule_ids:
        rule = db.get(RecurringRule, rule_id)
        if rule is None:
            continue
        try:
            total += generate_for_rule(db, rule, today)
            db.commit()
        except Exception:
            db.rollback()
            logger.exception("Recurring generation failed for rule=%s", rule_id)
    return total
