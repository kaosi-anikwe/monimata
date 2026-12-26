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
Nudge engine: evaluates DSL rules and creates Nudge rows, then pushes them.

Two kinds of row live in ``nudges``:

- **Nudges** (``trigger_type == "nudge"``): personal messages from the DSL rules
  about the user's own spending. One transaction raises at most one, from the
  matching rule with the highest ``priority``. The user's daily
  ``fatigue_limit`` caps both how many of one rule group's nudges are saved a
  day and how many nudges are pushed a day in all; one over the push cap is
  still listed, without a push. The "Nudges" switch (``enabled``) turns them off.
- **Updates** (every other ``trigger_type``): operational messages about bank
  alerts, statements, receipts and AI categorisation. Never limited and always
  listed; the "Updates" switch (``updates_push``) only stops their push. One
  that answers what the user just did (``asked``) is pushed all the same, quiet
  hours or not: they gave MoniMata a file, and are waiting to hear.

The nudge to review comes from ``review_nudge``, and the push for each Transaction
from ``transaction_push``, which isn't kept here.

Quiet hours, the daily limits and the clock in a rule's time conditions follow
the time zone of the user's most recently seen phone, Lagos by default.
A row created in quiet hours is kept with ``delivered_at = NULL`` and pushed by
the ``deliver_queued_nudges`` beat task once the quiet hours end.
"""

from __future__ import annotations

import logging
import random
from collections.abc import Iterable
from datetime import UTC, datetime, time, timedelta
from typing import TYPE_CHECKING, Literal, cast
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy.orm import Session

from app.core.clock import LAGOS
from app.core.money import format_money
from app.models.user import DAILY_NUDGES
from app.services.plans import is_running
from app.services.update_copy import TITLES, pick_template, say, voice_of

logger = logging.getLogger(__name__)

if TYPE_CHECKING:
    from app.models.ai_key import AiKeyProblem
    from app.models.bank_account import BankAccount
    from app.models.nudge import Nudge
    from app.models.transaction import Transaction
    from app.models.user import User
    from app.services.statements import ImportResult
    from app.services.update_copy import Voice

NUDGE = "nudge"
# The evening nudge to review, as its context's ``nudge_type``.
REVIEW_WAITING = "review_waiting"

# Where tapping an update takes the user. Nudges carry their rule's screen.
PUSH_SCREEN: dict[str, str] = {
    "statement_processed": "accounts",
    "statement_failed": "accounts",
    "receipt_duplicate": "transaction",
    "receipt_failed": "transactions",
    "ai_credential_invalid": "ai_settings",
    "alert_held": "accounts",
    "alert_held_closed": "accounts",
    "alerts_quiet": "accounts",
    "plan_invited": "invite",
    "plan_joined": "together",
    "plan_left": "together",
    "plan_removed": "plans",
    "plan_yours": "together",
    "plan_inherited": "together",
    "plan_owner": "together",
    "plan_lapsed": "plans",
}

# Bank alerts and receipts come from Nigerian banks, so their amounts are naira
# whatever the plan's currency.
ALERT_CURRENCY = "NGN"


def is_update(trigger_type: str) -> bool:
    return trigger_type != NUDGE


# ── The user's clock ──────────────────────────────────────────────────────────


def user_zone(user: User) -> ZoneInfo:
    """The time zone of the user's most recently seen phone, or Lagos."""
    for device in user.push_devices:
        try:
            return ZoneInfo(device.time_zone)
        except (ZoneInfoNotFoundError, ValueError):
            continue
    return LAGOS


def _is_quiet_hours(
    nudge_settings: dict, zone: ZoneInfo = LAGOS, at: datetime | None = None
) -> bool:
    """Whether ``at`` (default now) falls in the user's quiet hours, on their clock."""
    local = (at or datetime.now(UTC)).astimezone(zone).time()
    qs: str = nudge_settings.get("quiet_hours_start", "23:00")
    qe: str = nudge_settings.get("quiet_hours_end", "07:00")
    try:
        sh, sm = map(int, qs.split(":"))
        eh, em = map(int, qe.split(":"))
    except (ValueError, AttributeError):
        return False
    start = time(sh, sm)
    end = time(eh, em)
    if start == end:
        return False
    # The quiet window spans midnight when it starts later than it ends (23:00 → 07:00).
    if start > end:
        return local >= start or local < end
    return start <= local < end


def is_quiet(user: User, at: datetime | None = None) -> bool:
    return _is_quiet_hours(user.nudge_settings or {}, user_zone(user), at)


# ── Push ──────────────────────────────────────────────────────────────────────


def push_data(nudge: Nudge) -> dict:
    """The push's ``data``: the row's context plus the fields the app routes by."""
    ctx = nudge.context or {}
    data = {**ctx}
    data["trigger_type"] = nudge.trigger_type
    data["kind"] = "update" if is_update(nudge.trigger_type) else "nudge"
    data["nudge_id"] = nudge.id
    data["user_id"] = nudge.user_id
    data["plan_id"] = nudge.plan_id
    data["nudge_type"] = ctx.get("nudge_type") or nudge.trigger_type
    data["screen"] = ctx.get("screen") or PUSH_SCREEN.get(nudge.trigger_type, "nudges")
    if nudge.category_id:
        data["category_id"] = nudge.category_id
    return data


def wants_push(user: User, trigger_type: str) -> bool:
    ns = user.nudge_settings or {}
    if is_update(trigger_type):
        return bool(ns.get("updates_push", True))
    return bool(ns.get("enabled", True))


def _take_push_slot(user: User) -> bool:
    """Count one of today's nudge pushes, on the user's clock; False once the
    daily limit is used up. Updates don't count.

    A Redis failure lets the push through rather than lose it.
    """
    from app.core.redis_client import get_redis

    now = datetime.now(user_zone(user))
    key = f"rl:nudge_push:{user.id}:{now:%Y-%m-%d}"
    midnight = (now + timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
    limit = int((user.nudge_settings or {}).get("fatigue_limit", DAILY_NUDGES))
    try:
        r = get_redis()
        used = int(cast(int, r.incr(key)))
        r.expire(key, max(1, int((midnight - now).total_seconds())))
    except Exception:
        logger.warning("Daily push count failed for user=%s", user.id, exc_info=True)
        return True
    return used <= limit


def push_nudge(db: Session, user: User, nudge: Nudge, *, asked: bool = False) -> None:
    """Push a row to the user's phones, in the Android channel for its kind,
    unless the user turned that kind off or has had today's nudge pushes. The
    evening nudge to review goes whatever others went, and leaves them theirs.
    An answer to what the user just did (``asked``) goes with its kind off too."""
    from app.services.push_service import Push, push_to_user

    if not asked and not wants_push(user, nudge.trigger_type):
        return
    # Kept over quiet hours, and the plan has locked since. Updates still go:
    # one of them says so.
    if (
        nudge.plan_id is not None
        and not is_update(nudge.trigger_type)
        and not is_running(db, str(nudge.plan_id))
    ):
        return
    evening = (nudge.context or {}).get("nudge_type") == REVIEW_WAITING
    limited = not evening and not is_update(nudge.trigger_type)
    if limited and not _take_push_slot(user):
        logger.info("Daily push limit reached: nudge=%s user=%s listed only", nudge.id, user.id)
        return
    push_to_user(
        db,
        user,
        Push(
            title=nudge.title or "MoniMata",
            body=nudge.message,
            data=push_data(nudge),
            channel="updates" if is_update(nudge.trigger_type) else "nudges",
        ),
    )


# ── Core creator ─────────────────────────────────────────────────────────────


def create_nudge(
    db: Session,
    user: User,
    trigger_type: str,
    title: str,
    message: str,
    context: dict,
    category_id: str | None = None,
    *,
    plan_id: str | None = None,
    rule_id: str | None = None,
    send_push: bool = True,
    asked: bool = False,
) -> Nudge:
    """Save a nudge or update and push it, or keep it for after quiet hours.
    One that answers what the user just did (``asked``) doesn't wait.

    The push swallows its errors: the row is kept whatever happens to it.
    """
    from app.models.nudge import Nudge

    now = datetime.now(UTC)
    quiet = not asked and is_quiet(user, now)

    nudge = Nudge(
        user_id=user.id,
        plan_id=plan_id,
        trigger_type=trigger_type,
        title=title,
        message=message,
        context=context,
        category_id=category_id,
        rule_id=rule_id,
        delivered_at=None if quiet else now,
    )
    db.add(nudge)
    db.flush()  # gives nudge.id without committing the caller's transaction

    if send_push and not quiet:
        push_nudge(db, user, nudge, asked=asked)

    logger.info(
        "Nudge created: type=%s user=%s plan=%s queued=%s",
        trigger_type,
        user.id,
        plan_id,
        quiet,
    )
    return nudge


def deliver_queued(db: Session) -> set[str]:
    """Push every row kept during quiet hours whose user's quiet hours are over.

    Returns the ids of the users who got something.
    """
    from app.models.nudge import Nudge
    from app.models.user import User

    now = datetime.now(UTC)
    queued = (
        db.query(Nudge)
        .filter(Nudge.delivered_at.is_(None), Nudge.created_at < now)
        .order_by(Nudge.created_at)
        .all()
    )
    delivered: set[str] = set()
    for nudge in queued:
        user = db.get(User, nudge.user_id)
        if user is None:
            continue
        if is_quiet(user, now):
            continue
        nudge.delivered_at = now
        push_nudge(db, user, nudge)
        delivered.add(str(user.id))
    db.commit()
    return delivered


# ── Updates ───────────────────────────────────────────────────────────────────


def _update(
    db: Session,
    user: User,
    key: str,
    trigger_type: str,
    context: dict,
    *,
    plan_id: str | None,
    asked: bool = False,
    **values: object,
) -> Nudge:
    """Create an update whose title and message are ``key`` in the user's voice.
    ``asked`` as for ``create_nudge``."""
    nudge = create_nudge(
        db,
        user,
        trigger_type,
        (TITLES.get(key) or TITLES[trigger_type]).format(**values),
        say(key, voice_of(user.nudge_settings), **values),
        context={"nudge_type": trigger_type, "screen": PUSH_SCREEN[trigger_type], **context},
        plan_id=plan_id,
        asked=asked,
    )
    db.commit()
    return nudge


def send_statement_processed_push(
    db: Session,
    user: User,
    bank_name: str,
    result: ImportResult,
    *,
    plan_id: str,
    account_id: str,
    asked: bool = False,
) -> Nudge:
    """Update: a statement was read. Says only the counts that aren't zero."""
    parts = [
        (result.added, "{n} added"),
        (result.matched, "{n} already here"),
        (result.history, "{n} from before the starting balance"),
    ]
    summary = ", ".join(text.format(n=n) for n, text in parts if n) or "nothing new"
    return _update(
        db,
        user,
        "statement_processed_adjusted" if result.adjusted else "statement_processed",
        "statement_processed",
        {
            "bank_name": bank_name,
            "imported": result.added + result.history,
            "updated": result.matched,
            "account_id": account_id,
        },
        plan_id=plan_id,
        asked=asked,
        bank_name=bank_name,
        summary=summary,
    )


def send_statement_failed_push(
    db: Session,
    user: User,
    bank_name: str,
    *,
    plan_id: str | None = None,
    account_id: str | None = None,
    asked: bool = False,
) -> Nudge:
    return _update(
        db,
        user,
        "statement_failed",
        "statement_failed",
        {"bank_name": bank_name, "account_id": account_id},
        plan_id=plan_id,
        asked=asked,
        bank_name=bank_name,
    )


def send_receipt_duplicate_push(
    db: Session,
    user: User,
    amount: int,
    transaction_id: str,
    *,
    plan_id: str,
) -> Nudge:
    """Update: a receipt shared from another app is of a transaction that's
    already there. ``amount`` is the absolute amount in naira milliunits."""
    amount_display = format_money(amount, ALERT_CURRENCY)
    return _update(
        db,
        user,
        "receipt_duplicate",
        "receipt_duplicate",
        {
            "amount": amount,
            "amount_display": amount_display,
            "currency": ALERT_CURRENCY,
            "transaction_id": transaction_id,
        },
        plan_id=plan_id,
        asked=True,
        amount=amount_display,
    )


def send_shared_file_failed_push(
    db: Session,
    user: User,
    reason: Literal["unreadable", "no_account", "closed", "no_access"],
    *,
    kind: Literal["receipt", "statement"] = "receipt",
    account: str = "",
) -> Nudge:
    """Update: nothing came of a file shared from another app, and why.
    ``account`` is the name of the closed one it's for."""
    return _update(
        db,
        user,
        f"shared_{reason}",
        f"{kind}_failed",
        {"reason": reason} | ({"screen": "accounts"} if reason in ("no_account", "closed") else {}),
        plan_id=None,
        asked=True,
        kind=kind,
        account=account,
    )


# ── DSL evaluation path ───────────────────────────────────────────────────────


def _get_event_type(tx: Transaction) -> str:
    """Map a Transaction to one of the four DSL event buckets."""
    if tx.type == "credit":
        return "credit_cat" if tx.category_id else "credit_uncat"
    return "debit_cat" if tx.category_id else "debit_uncat"


# Facts that are amounts of money. A condition on one compares against a
# threshold in the rule's own currency.
MONEY_FACTS = frozenset({"tx.amt", "cat.amt", "cat.spent", "cat.rem"})


def compares_money(conds: dict) -> bool:
    """Whether any condition in a rule's tree compares an amount of money."""
    for node in conds.get("rules", []):
        if "rules" in node:
            if compares_money(node):
                return True
            continue
        if node.get("fact") in MONEY_FACTS:
            return True
        if node.get("op") == "count_where":
            if (node.get("val") or {}).get("filter", {}).get("fact") == "tx.amt":
                return True
    return False


def runs_in(rule: dict, currency: str) -> bool:
    """A rule runs for a plan in its own currency; one that compares no money
    runs for every plan."""
    return rule.get("currency", ALERT_CURRENCY) == currency or not compares_money(rule["conds"])


def _words(rule: dict, voice: Voice, context: dict) -> tuple[str, str] | None:
    """A matched rule's title and message, or None when it has none for this
    transaction.

    A template that names a missing value is passed over for one that doesn't:
    no share of a budget is spent when nothing is assigned to the category.
    """
    from app.services.dsl_engine import MissingValue, render

    slug: str = rule["slug"]
    raw_title: str = rule.get("title", "")
    templates = pick_template(rule["action"]["tmpls"], voice)
    for template in random.sample(templates, len(templates)):
        try:
            title = render(raw_title, context) if raw_title else slug.replace("_", " ").title()
            return title, render(template, context)
        except MissingValue:
            continue
        except (LookupError, AttributeError, TypeError, ValueError) as exc:
            # The rule is wrong, not the code: its slug says where to look.
            logger.warning("Nudge rule %s has a bad template: %s", slug, type(exc).__name__)
    return None


def _run_dsl_nudges(db: Session, user: User, tx: Transaction) -> None:
    """
    Evaluate the active DSL rules for the event type implied by `tx` and save
    one nudge, from the matching rule with the highest priority.
    """
    from app.core.clock import month_of
    from app.core.redis_client import load_rules_for_evt
    from app.models.category import Category
    from app.models.plan import Plan
    from app.models.transaction import Transaction as TxModel
    from app.services.budget_engine import Ledger
    from app.services.dsl_engine import (
        filter_rules_by_gid_rate_limit,
        hydrate_context,
        in_last_days,
        record_rule_hit,
        run_dsl_rules,
        set_gid_rate_limit,
    )

    plan = db.get(Plan, tx.plan_id)
    currency = plan.currency if plan is not None else ALERT_CURRENCY

    evt_type = _get_event_type(tx)
    rules = [r for r in load_rules_for_evt(evt_type) if runs_in(r, currency)]
    if not rules:
        return

    ns = user.nudge_settings or {}
    zone = user_zone(user)
    fatigue_limit = int(ns.get("fatigue_limit", DAILY_NUDGES))
    rules = filter_rules_by_gid_rate_limit(rules, user.id, fatigue_limit, zone=zone)
    if not rules:
        return

    # One history query covers all surviving rules — use the largest window.
    # Each rule then counts only its own days of it.
    max_days_back = max(r.get("days_back", 0) for r in rules)
    history: list[TxModel] = []
    if max_days_back > 0:
        cutoff = datetime.now(UTC) - timedelta(days=max_days_back)
        history = (
            db.query(TxModel)
            .filter(
                TxModel.plan_id == tx.plan_id,
                TxModel.date >= cutoff,
                TxModel.id != tx.id,
            )
            .order_by(TxModel.date.desc())
            .all()
        )

    cat: Category | None = db.get(Category, tx.category_id) if tx.category_id else None
    bm = None
    target = None
    if cat is not None and tx.category_id is not None:
        bm = Ledger.load(db, tx.plan_id).category(tx.category_id, month_of(tx.date))
        target = cat.target  # lazy-loads via the Category → CategoryTarget relationship

    context = hydrate_context(tx, cat, bm, history, target=target, currency=currency, zone=zone)
    voice = voice_of(ns)

    # Categorised events bind the nudge to the category for dedup purposes.
    cid = tx.category_id if evt_type.endswith("_cat") else None
    looked_back = context["hist"].txs
    matched: list[tuple[dict, int]] = []
    for rule in rules:
        context["hist"].txs = in_last_days(looked_back, rule.get("days_back", 0))
        matched += run_dsl_rules([rule], context)
    # Most urgent first; rules of equal priority keep their order.
    matched.sort(key=lambda m: -m[0].get("priority", 50))

    for i, (rule, match_count) in enumerate(matched):
        slug = rule["slug"]

        # Restore the correct match_count snapshot before rendering the template.
        context["hist"].match_count = match_count
        words = _words(rule, voice, context)
        if words is None:
            continue
        title, message = words

        # Build enriched context for the nudge detail view and push payload.
        screen = rule.get("action", {}).get("screen", "nudges")
        nudge_context: dict = {
            "nudge_type": slug,
            "slug": slug,
            "gid": rule["gid"],
            "evt_type": evt_type,
            "screen": screen,
            "transaction_id": tx.id,
            "category_id": cid,
            "category_name": context["cat"].name if context["cat"].name else None,
            "amount": tx.amount,
            "currency": currency,
            "match_count": match_count,
        }
        # Budget context (when available)
        if context["cat"].spend_pct is not None:
            nudge_context["spend_pct"] = round(context["cat"].spend_pct, 4)
        if context["cat"].amt is not None:
            nudge_context["budget_amount"] = int(context["cat"].amt)
        if context["cat"].rem is not None:
            nudge_context["budget_remaining"] = int(context["cat"].rem)

        create_nudge(
            db,
            user,
            NUDGE,
            title,
            message,
            context=nudge_context,
            category_id=cid,
            plan_id=tx.plan_id,
            rule_id=rule["id"],
        )
        try:
            set_gid_rate_limit(user.id, rule["gid"], zone=zone)
            record_rule_hit(rule["id"], user_id=user.id)
        except Exception:
            logger.warning(
                "Failed to set GID rate limit: gid=%s user=%s",
                rule["gid"],
                user.id,
                exc_info=True,
            )
        # One nudge per transaction: the other matches count as suppressed.
        _suppress([r["id"] for r, _ in matched[i + 1 :]], user)
        return


def _suppress(rule_ids: list[str], user: User) -> None:
    from app.services.dsl_engine import record_suppressed_hits

    try:
        record_suppressed_hits(rule_ids, user_id=user.id)
    except Exception:
        logger.warning("Failed to record suppressed rules for user=%s", user.id, exc_info=True)


def evaluate_transaction_nudges(db: Session, tx: Transaction) -> None:
    """
    Evaluate all active DSL nudge rules for a newly categorized transaction
    and create any applicable Nudge rows.

    Called from the `categorize_transactions` Celery task, after the
    transaction's own push.
    """
    from app.models.user import User

    # Nudges are personal: they go to the member the transaction came from.
    # Transactions MoniMata generates (recurring, system) have no such member.
    if not tx.created_by:
        return
    # A statement brings in days or weeks at once. Its one Update covers them;
    # a nudge about each would be old news, and history isn't in the Plan.
    if tx.source.value == "statement" or not tx.counts:
        return
    if not is_running(db, str(tx.plan_id)):
        return
    user: User | None = db.get(User, tx.created_by)
    if not user:
        return
    ns = user.nudge_settings or {}
    if not ns.get("enabled", True):
        return

    try:
        _run_dsl_nudges(db, user, tx)
    except Exception:
        logger.exception("_run_dsl_nudges failed for tx=%s", tx.id)


def evaluate_filed(db: Session, txs: Iterable[Transaction]) -> bool:
    """Nudges for Transactions the user just filed together: one look at each
    Category, by its latest. Returns whether there was anything to look at."""
    latest: dict[str, Transaction] = {}
    for tx in txs:
        if tx.type == "debit" and tx.category_id is not None:
            key = str(tx.category_id)
            if key not in latest or tx.date > latest[key].date:
                latest[key] = tx
    for tx in latest.values():
        evaluate_transaction_nudges(db, tx)
    return bool(latest)


def send_ai_key_update(db: Session, user: User, problem: AiKeyProblem, provider: str) -> Nudge:
    """Tell the user their AI key was refused, or its account has no credit."""
    return _update(
        db,
        user,
        f"ai_key_{problem}",
        "ai_credential_invalid",
        {},
        plan_id=None,
        provider=provider,
    )


def send_alert_held(db: Session, user: User, *, reason: str, bank_name: str, account: str) -> Nudge:
    """Tell the user once that alerts are waiting for an account."""
    if reason == "closed":
        return _update(
            db, user, "alert_held_closed", "alert_held_closed", {}, plan_id=None, account=account
        )
    return _update(
        db,
        user,
        f"alert_held_{reason}",
        "alert_held",
        {},
        plan_id=None,
        bank_name=bank_name,
        account=account,
    )


def send_alerts_quiet(db: Session, user: User, *, account: BankAccount, days: int) -> Nudge:
    """Tell the user an account's alerts have stopped arriving."""
    return _update(
        db,
        user,
        "alerts_quiet",
        "alerts_quiet",
        {"account_id": str(account.id)},
        plan_id=str(account.plan_id),
        account=account.alias or account.institution,
        days=days,
    )


def send_plan_update(
    db: Session, user: User, key: str, words: dict[str, str], *, plan_id: str | None, context: dict
) -> Nudge:
    """Tell the user something changed about who shares a plan."""
    return _update(
        db, user, key, key, context, plan_id=plan_id, plan=words["plan"], name=words["name"]
    )
