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

"""Statements: opening a bank's PDF and bringing it into an account.

A statement is the bank's settled record, so what it lists wins. Each of its
rows does one of three things:

- **matches** a transaction already there: by the bank's reference, or, when
  either side has none, by amount and direction within a day. The statement's
  values replace the ones MoniMata read and are locked. The category, memo,
  splits, Transfer and first description stay.
- is **added** as new.
- is added as a **possible duplicate** when it could be any of several, for
  Review to ask about.

Rows from before the account started are history (ADR 0008).

Reconciling before a statement arrives records what was missing as one
adjustment. When the statement brings in the transactions themselves, the
adjustment shrinks by as much, so nothing counts twice.
"""

from __future__ import annotations

import base64
import hashlib
import logging
from collections import defaultdict
from collections.abc import Iterable
from dataclasses import dataclass, field
from datetime import UTC, date, datetime, timedelta
from typing import cast

from rapidfuzz import fuzz
from sqlalchemy.orm import Session

from app.core import clock
from app.models.bank_account import BankAccount
from app.models.transaction import (
    RECONCILIATION,
    STARTING_BALANCE,
    Transaction,
    TransactionSource,
)
from app.services.balances import balance_at
from app.services.held_alerts import account_number
from app.services.ingestion import (
    ParsedStatement,
    ParsedTransaction,
    derive_statement_password,
    identify_statement,
)
from app.services.ingestion.registry import _STATEMENT_PARSERS, get_bank

logger = logging.getLogger(__name__)

# A statement still "being read" after this has been lost with its worker.
READING_LIMIT = timedelta(minutes=10)
# Banks can post a transaction the day after its alert.
_DAY_LAG = 1


# ── Opening the file ─────────────────────────────────────────────────────────


@dataclass
class OpenedStatement:
    bank_slug: str
    account_number: str
    password: str


def open_statement(
    content: bytes, accounts: Iterable[BankAccount], email_body: str = ""
) -> OpenedStatement | None:
    """Whose statement this is, or None when MoniMata can't open it.

    A locked PDF is tried with the password its bank makes from the account
    number, for each of ``accounts`` whose bank locks its statements.
    """
    found = identify_statement(content, email_body)
    if found is not None:
        return OpenedStatement(found[1], found[0], "")
    for account in accounts:
        slug = account.bank_slug
        parser = _STATEMENT_PARSERS.get(slug) if slug else None
        number = account_number(account)
        if slug is None or parser is None or number is None:
            continue
        password = derive_statement_password(slug, number)
        if not password:
            continue
        try:
            found = parser.identify(content, email_body, password)
        except Exception:
            continue
        if found is not None:
            return OpenedStatement(slug, found[0], password)
    return None


def is_reading(account: BankAccount) -> bool:
    started = account.statement_reading_at
    return started is not None and datetime.now(UTC) - started < READING_LIMIT


def start_reading(
    db: Session,
    content: bytes,
    filename: str,
    opened: OpenedStatement,
    account: BankAccount,
    user_id: str,
    *,
    asked: bool = False,
) -> None:
    """Read the statement in the background. Raises when it can't be queued.
    ``asked`` when the user gave it themselves, so is waiting to hear."""
    from app.worker.celery_app import CeleryTask
    from app.worker.tasks import process_bank_statement
    from app.ws_manager import notify_plan

    account.statement_reading_at = datetime.now(UTC)
    db.commit()
    try:
        cast(CeleryTask, process_bank_statement).delay(
            base64.b64encode(content).decode(),
            filename,
            opened.bank_slug,
            str(account.id),
            user_id,
            opened.password,
            asked=asked,
        )
    except Exception:
        account.statement_reading_at = None
        db.commit()
        raise
    notify_plan(db, account.plan_id, ["accounts"])


# ── Bringing it in ───────────────────────────────────────────────────────────


@dataclass
class ImportResult:
    """What an import did. ``added`` counts new rows that count in the Plan,
    ``history`` new ones from before the account started."""

    added: int = 0
    matched: int = 0
    history: int = 0
    # A reconciliation adjustment changed or went.
    adjusted: bool = False
    new_ids: list[str] = field(default_factory=list)


def _signed(row: ParsedTransaction) -> int:
    return -row.amount if row.transaction_type == "debit" else row.amount


def _row_ref(row: ParsedTransaction, when: datetime) -> str:
    """The row's reference, or one made from the row when the bank prints none."""
    if row.transaction_ref:
        return row.transaction_ref
    key = f"{when.isoformat()}|{_signed(row)}|{row.balance}|{row.narration}"
    return f"row-{hashlib.sha256(key.encode()).hexdigest()[:16]}"


def _likeness(tx: Transaction, row: ParsedTransaction) -> float:
    return fuzz.token_set_ratio(tx.narration.lower(), (row.narration or "").lower())


@dataclass
class _Row:
    parsed: ParsedTransaction
    when: datetime
    ref: str

    @property
    def day(self) -> date:
        return clock.local_date(self.when)


def _pair(
    rows: list[_Row], candidates: list[Transaction]
) -> tuple[dict[int, Transaction], dict[int, Transaction]]:
    """Pair rows with transactions of the same amount and direction.

    Returns the certain matches, and for rows that could be any of several
    transactions the likeliest one; both keyed by the row's place in ``rows``.
    """
    certain: dict[int, Transaction] = {}
    unsure: dict[int, Transaction] = {}

    # Only what sits within a day of each other can match, so runs of days
    # with a longer gap between them are settled apart.
    events: list[tuple[date, int | None, Transaction | None]] = [
        *((r.day, i, None) for i, r in enumerate(rows)),
        *((clock.local_date(t.date), None, t) for t in candidates),
    ]
    events.sort(key=lambda e: e[0])
    runs: list[list[tuple[date, int | None, Transaction | None]]] = []
    for event in events:
        if runs and (event[0] - runs[-1][-1][0]).days <= _DAY_LAG:
            runs[-1].append(event)
        else:
            runs.append([event])

    for run in runs:
        mine = [i for _, i, _ in run if i is not None]
        theirs = [t for _, _, t in run if t is not None]
        if not mine or not theirs:
            continue
        options = sorted(
            (
                (apart, -_likeness(t, rows[i].parsed), i, n)
                for i in mine
                for n, t in enumerate(theirs)
                if (apart := abs((clock.local_date(t.date) - rows[i].day).days)) <= _DAY_LAG
            ),
        )
        taken: set[int] = set()
        if len(theirs) <= len(mine):
            # Every transaction has a row to go to, so the nearest pairs are
            # right: equal amounts are only told apart by day and words.
            for _, _, i, n in options:
                if i not in certain and n not in taken:
                    certain[i] = theirs[n]
                    taken.add(n)
            continue
        for i in mine:
            near = [o for o in options if o[2] == i and o[3] not in taken]
            same_day = [o for o in near if o[0] == 0]
            choices = same_day or near
            if len(choices) == 1:
                certain[i] = theirs[choices[0][3]]
                taken.add(choices[0][3])
            elif choices:
                unsure[i] = theirs[choices[0][3]]
    return certain, unsure


def resize_splits(tx: Transaction, change: int) -> None:
    """Keep the split lines adding up to the transaction's new amount."""
    if not tx.is_split or not change:
        return
    last = tx.splits[-1] if tx.splits else None
    if last is not None and last.amount + change > 0:
        last.amount += change
    else:
        tx.splits.clear()
        tx.is_split = False


def _settle(tx: Transaction, row: _Row, day_only: bool, bank_ref: str | None) -> None:
    """Give the transaction the statement's values, and lock them."""
    from app.services.expected import give_way

    if day_only:
        # Keep the time MoniMata knows, on the day the bank says.
        day = row.day - clock.local_date(tx.date)
        tx.date = tx.date + day
    else:
        tx.date = row.when
    resize_splits(tx, row.parsed.amount - abs(tx.amount))
    tx.amount = _signed(row.parsed)
    tx.type = row.parsed.transaction_type
    if row.parsed.balance is not None:
        tx.balance_after = row.parsed.balance
    tx.statement_ref = row.ref
    if tx.recorded_half or tx.from_repeat:
        give_way(tx, TransactionSource.statement, row.parsed.narration)
    # So the bank's alert is known for the same one if it comes later.
    tx.external_ref = tx.external_ref or bank_ref


def _adjustments(db: Session, account: BankAccount) -> list[Transaction]:
    return (
        db.query(Transaction)
        .filter(
            Transaction.account_id == account.id,
            Transaction.source == TransactionSource.system,
            Transaction.narration == RECONCILIATION,
        )
        .order_by(Transaction.date, Transaction.created_at)
        .all()
    )


def _set_adjustment(db: Session, tx: Transaction, amount: int) -> None:
    if amount == 0:
        db.delete(tx)
        return
    tx.amount = amount
    tx.type = "credit" if amount > 0 else "debit"


def _settle_adjustments(
    db: Session,
    account: BankAccount,
    changes: list[tuple[datetime, int]],
    since: datetime,
    statement: ParsedStatement,
) -> bool:
    """Take what the statement brought in back out of the user's adjustments.

    Reconciling said what the balance was at that moment. That's still true,
    so an adjustment gives up whatever has now been added before it. Then, if
    the account still doesn't close where the statement does, the statement's
    own adjustments make up the rest.
    """
    adjusted = False
    after = datetime.min.replace(tzinfo=UTC)
    for tx in _adjustments(db, account):
        change = sum(amount for when, amount in changes if after < when <= tx.date)
        after = tx.date
        if change:
            _set_adjustment(db, tx, tx.amount - change)
            adjusted = True
    db.flush()

    closing, at = statement.closing_balance, statement.closing_at
    if closing is None or at is None or at < account.starts_at:
        return adjusted
    current = _adjustments(db, account)
    within = [tx for tx in current if since <= tx.date <= at]
    later = next((tx for tx in current if tx.date > at), None)
    gap = closing - balance_at(db, account, at)
    if within and gap:
        *others, last = within
        total = gap + sum(tx.amount for tx in within)
        for tx in others:
            db.delete(tx)
        _set_adjustment(db, last, total)
        # What the user said the balance was after the statement still holds.
        if later is not None:
            _set_adjustment(db, later, later.amount - gap)
        db.flush()
        adjusted = True
    return adjusted


def import_statement(
    db: Session, account: BankAccount, statement: ParsedStatement, user_id: str
) -> ImportResult:
    """Bring a statement's transactions into the account. The caller commits."""
    from app.services.categorization import clean_narration
    from app.services.expected import REPEAT_DAYS_APART, other_kind, other_merchant

    result = ImportResult()
    rows: list[_Row] = []
    seen: set[str] = set()
    for parsed in statement.transactions:
        if parsed.transaction_date is None:
            continue
        ref = _row_ref(parsed, parsed.transaction_date)
        if ref in seen:
            continue
        seen.add(ref)
        rows.append(_Row(parsed, parsed.transaction_date, ref))

    here = db.query(Transaction).filter(Transaction.account_id == account.id).all()
    by_ref: dict[str, Transaction] = {}
    for tx in here:
        by_ref.update({ref: tx for ref in (tx.external_ref, tx.statement_ref) if ref})

    matches: dict[int, Transaction] = {}
    unsure: dict[int, Transaction] = {}
    for i, row in enumerate(rows):
        if (known := by_ref.get(row.ref)) is not None:
            matches[i] = known
    taken = {tx.id for tx in matches.values()}

    # The rest, by amount and direction within a day.
    refs = [r.parsed.transaction_ref for r in rows if r.parsed.transaction_ref]
    waiting: dict[int, list[Transaction]] = defaultdict(list)
    for tx in here:
        if (
            tx.id not in taken
            and tx.statement_ref is None
            and tx.source != TransactionSource.system
            and tx.narration != STARTING_BALANCE
            # Two different bank references are two transactions. A receipt can
            # have the other bank's, or the one both share.
            and (
                statement.made_refs
                or tx.external_ref is None
                or (tx.source == TransactionSource.receipt and other_kind(tx.external_ref, refs))
            )
        ):
            waiting[tx.amount].append(tx)
    unknown: dict[int, list[int]] = defaultdict(list)
    for i, row in enumerate(rows):
        if i not in matches and _signed(row.parsed) in waiting:
            unknown[_signed(row.parsed)].append(i)
    for amount, places in unknown.items():
        certain, maybe = _pair([rows[i] for i in places], waiting[amount])
        matches.update({places[n]: tx for n, tx in certain.items()})
        unsure.update({places[n]: tx for n, tx in maybe.items()})

    # A repeat can be paid some days off its date.
    taken = {tx.id for tx in matches.values()} | {tx.id for tx in unsure.values()}
    for i, row in enumerate(rows):
        if i in matches or i in unsure:
            continue
        repeats = [
            tx
            for tx in waiting.get(_signed(row.parsed), [])
            if tx.from_repeat
            and tx.id not in taken
            and abs((clock.local_date(tx.date) - row.day).days) <= REPEAT_DAYS_APART
            and not other_merchant(tx, row.parsed.narration)
        ]
        if repeats:
            matches[i] = min(
                repeats, key=lambda tx: abs((clock.local_date(tx.date) - rows[i].day).days)
            )
            taken.add(matches[i].id)

    # What moved the balance, and when, for the adjustments.
    changes: list[tuple[datetime, int]] = []
    bank = get_bank(account.bank_slug) if account.bank_slug else None
    for i, row in enumerate(rows):
        bank_ref = None if statement.made_refs else row.parsed.transaction_ref
        found = matches.get(i)
        if found is not None:
            before = (found.date, found.amount) if found.counts else None
            _settle(found, row, statement.day_only, bank_ref)
            now = (found.date, found.amount) if found.counts else None
            if before != now:
                changes += [(before[0], -before[1])] if before else []
                changes += [now] if now else []
            result.matched += 1
            continue
        narration = row.parsed.narration or (
            f"{bank.display_name if bank else account.institution} "
            f"{row.parsed.transaction_type.capitalize()}"
        )
        tx = Transaction(
            plan_id=account.plan_id,
            created_by=user_id,
            account=account,
            date=row.when,
            amount=_signed(row.parsed),
            narration=narration,
            cleaned_narration=clean_narration(narration),
            type=row.parsed.transaction_type,
            balance_after=row.parsed.balance,
            source=TransactionSource.statement,
            external_ref=bank_ref,
            statement_ref=row.ref,
            possible_duplicate_of=unsure[i].id if i in unsure else None,
        )
        db.add(tx)
        db.flush()
        result.new_ids.append(str(tx.id))
        if tx.counts:
            result.added += 1
            changes.append((tx.date, tx.amount))
        else:
            result.history += 1
    db.flush()

    since = min((row.when for row in rows), default=None)
    if since is not None:
        result.adjusted = _settle_adjustments(db, account, changes, since, statement)

    closes = statement.closing_at
    if (
        statement.closing_balance is not None
        and closes is not None
        and (account.statement_balance_at is None or closes >= account.statement_balance_at)
    ):
        account.statement_balance = statement.closing_balance
        account.statement_balance_at = closes
    account.last_synced_at = datetime.now(UTC)
    db.flush()
    return result


# ── An alert that comes after its statement ──────────────────────────────────


def already_on_statement(
    db: Session, account: BankAccount, *, amount: int, when: datetime, ref: str | None
) -> bool:
    """Whether a statement already listed what this alert is about.

    ``amount`` is signed. Matches on amount and direction within a day, for
    banks whose alerts or statements carry no reference; a shared reference is
    checked before this. The row is marked as having had its alert, so the
    next one like it isn't taken for the same.
    """
    until = account.statement_balance_at
    day = clock.local_date(when)
    if until is None or day > clock.local_date(until):
        return False
    start, _ = clock.day_bounds(day - timedelta(days=_DAY_LAG))
    _, end = clock.day_bounds(day + timedelta(days=_DAY_LAG))
    query = db.query(Transaction).filter(
        Transaction.account_id == account.id,
        Transaction.statement_ref.isnot(None),
        Transaction.source != TransactionSource.bank_alert,
        Transaction.amount == amount,
        Transaction.date >= start,
        Transaction.date < end,
    )
    if ref:
        query = query.filter(Transaction.external_ref.is_(None))
    found = min(query.all(), key=lambda t: abs((clock.local_date(t.date) - day).days), default=None)
    if found is None:
        return False
    # Only a transaction added by hand counts from earlier on the day its account
    # started, so one from then stays as it is.
    if found.source != TransactionSource.manual or found.date >= account.starts_at:
        found.source = TransactionSource.bank_alert
    found.external_ref = found.external_ref or ref
    db.flush()
    return True
