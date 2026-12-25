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
DSL Engine — stateless evaluation core for dynamic nudge rules.

Responsibilities:
  1. Operator registry      — 13 operators
  2. Context hydration      — builds a SimpleNamespace context dict from ORM
                              objects (Transaction, Category, CategoryMonth)
  3. Recursive evaluator    — evaluate_rule() walks conds blocks (plain dicts
                              as loaded from Redis)
  4. Templates              — render() fills in a rule's title and messages
  5. GID rate-limit filter  — prunes rules whose group already fired today
  6. Batch runner           — run_dsl_rules() iterates survivors and returns
                              (matched_rule, match_count) pairs
"""

from __future__ import annotations

import calendar
import logging
import operator
import string
from datetime import UTC, datetime, timedelta, timezone, tzinfo
from types import SimpleNamespace
from typing import TYPE_CHECKING, Any

from app.core.currencies import DEFAULT_CURRENCY
from app.core.money import format_money
from app.models.user import DAILY_NUDGES

if TYPE_CHECKING:
    from app.models.category import Category
    from app.models.target import CategoryTarget
    from app.models.transaction import Transaction
    from app.services.budget_engine import CategoryMonth

logger = logging.getLogger(__name__)

# West Africa Time — UTC+1, no DST.
WAT = timezone(timedelta(hours=1))


class Money(int):
    """An amount in milliunits (app/core/money.py) that renders in its
    currency in ``str.format`` templates.

    Behaves as a plain ``int`` for all arithmetic and comparison operators
    (so DSL conditions like ``tx.amt gte 50000000`` compare milliunits), but
    ``str()`` / ``format()`` produce a readable amount::

        >>> f"{Money(50_000_000, 'NGN')}"
        '₦50,000.00'
        >>> Money(-3_500_000, "NGN") >= 0
        False
    """

    currency: str

    def __new__(cls, value: int, currency: str = DEFAULT_CURRENCY) -> Money:
        obj = super().__new__(cls, value)
        obj.currency = currency
        return obj

    def __format__(self, spec: str) -> str:
        if spec:
            return int.__format__(self, spec)
        return format_money(self, self.currency)

    def __str__(self) -> str:
        return format_money(self, self.currency)


# =====================================================================
# 1. OPERATOR REGISTRY
# =====================================================================


def _parse_dt(dt_str: str) -> datetime:
    """Parse a possibly-Z-suffixed ISO datetime string into a timezone-aware datetime."""
    return datetime.fromisoformat(dt_str.replace("Z", "+00:00"))


def _day_in(dt_str: str, allowed_days: list[str]) -> bool:
    mapping = {0: "MON", 1: "TUE", 2: "WED", 3: "THU", 4: "FRI", 5: "SAT", 6: "SUN"}
    return mapping[_parse_dt(dt_str).weekday()] in allowed_days


def _dom_range(dt_str: str, bounds: list[int]) -> bool:
    return bounds[0] <= _parse_dt(dt_str).day <= bounds[1]


def _date_range(dt_str: str, date_bounds: list[str]) -> bool:
    tx_date = _parse_dt(dt_str).date()
    start = datetime.strptime(date_bounds[0], "%Y-%m-%d").date()
    end = datetime.strptime(date_bounds[1], "%Y-%m-%d").date()
    return start <= tx_date <= end


def _date_in(dt_str: str, specific_dates: list[str]) -> bool:
    return _parse_dt(dt_str).strftime("%Y-%m-%d") in specific_dates


def _hour_in(dt_str: str, allowed_hours: list[int]) -> bool:
    return _parse_dt(dt_str).hour in allowed_hours


def _hour_range(dt_str: str, bounds: list[int]) -> bool:
    hour = _parse_dt(dt_str).hour
    start, end = bounds[0], bounds[1]
    if start <= end:
        return start <= hour <= end
    # Overnight wrap — e.g. [22, 4] covers 22:00 → 04:59
    return hour >= start or hour <= end


def _count_where(
    transactions_list: list[dict],
    config: dict,
    context: dict,
) -> bool:
    """
    Filter hist.txs entries against config["filter"], compare the count
    against config["cond"], and write the result into context["hist"].match_count
    so it is available to the action template renderer.

    The "curr.cid" macro in filter.val is resolved to the current
    transaction's category_id at evaluation time.
    """
    flt = config["filter"]
    cond = config["cond"]

    target_val: Any = flt["val"]
    if target_val == "curr.cid":
        target_val = get_nested_value(context, "tx.cid")

    # "tx.cid" → "cid" — extract the leaf field name used in each hist item dict
    fact_key = flt["fact"].split(".")[-1]
    matched_count = sum(1 for item in transactions_list if item.get(fact_key) == target_val)

    # Side effect: expose count for template rendering (reset to 0 in run_dsl_rules)
    context["hist"].match_count = matched_count

    op_func = DSL_OPERATORS.get(cond["op"])
    if op_func is None:
        return False
    return bool(op_func(matched_count, cond["val"]))


DSL_OPERATORS: dict[str, Any] = {
    "eq": operator.eq,
    "neq": operator.ne,
    "gt": operator.gt,
    "lt": operator.lt,
    "gte": operator.ge,
    "lte": operator.le,
    "day_in": _day_in,
    "dom_range": _dom_range,
    "date_range": _date_range,
    "date_in": _date_in,
    "hour_in": _hour_in,
    "hour_range": _hour_range,
    "count_where": _count_where,
}


# =====================================================================
# 2. CONTEXT RESOLVER
# =====================================================================


def get_nested_value(data: object, map_path: str) -> Any:
    """
    Traverse a dot-notated path through a mixed dict / SimpleNamespace tree.

    Returns None if any segment is missing rather than raising an exception.
    """
    current: object = data
    for part in map_path.split("."):
        if current is None:
            return None
        if isinstance(current, dict):
            current = current.get(part)
        else:
            current = getattr(current, part, None)
    return current


# =====================================================================
# 3. RECURSIVE EVALUATOR
# =====================================================================


def evaluate_rule(conds_block: dict, context: dict) -> bool:
    """
    Recursively evaluate a conds block loaded from the DSL schema.

    conds_block is a plain dict (as deserialized from Redis JSON).
    A nested conds block is distinguished from a leaf rule by the presence
    of both "op" and "rules" keys.

    Operator exceptions for individual leaf rules are caught and treated
    as non-matches — a broken leaf never aborts sibling evaluation.
    """
    logical_op: str = conds_block.get("op", "AND")
    results: list[bool] = []

    for rule in conds_block.get("rules", []):
        # Nested block — recurse
        if "rules" in rule:
            results.append(evaluate_rule(rule, context))
            continue

        fact_value = get_nested_value(context, rule["fact"])
        target_val = rule["val"]
        op_name: str = rule["op"]
        op_func = DSL_OPERATORS.get(op_name)

        if op_func is None:
            logger.warning("Unknown DSL operator: %r — treating as False", op_name)
            results.append(False)
            continue

        if fact_value is None:
            results.append(False)
            continue

        try:
            if op_name == "count_where":
                results.append(op_func(fact_value, target_val, context))
            else:
                results.append(bool(op_func(fact_value, target_val)))
        except Exception as exc:
            # Not the fact's value: it can be the user's transactions.
            logger.warning(
                "Operator %r raised %s on fact=%s val=%r — treating as False",
                op_name,
                type(exc).__name__,
                rule["fact"],
                target_val,
            )
            results.append(False)

    if not results:
        return False
    if logical_op == "AND":
        return all(results)
    return any(results)  # OR


# =====================================================================
# 4. CONTEXT HYDRATION
# =====================================================================


def _budget_time_ratio(
    bm: CategoryMonth | None,
    target: CategoryTarget | None,
) -> float | None:
    """
    Fraction of the current budget *period* that has elapsed (on the user's clock, `zone`).

    Dispatch by target.frequency:
      weekly  — Mon=1/7 … Sun=7/7  (no DB fields needed)
      monthly — today.day / days_in_month, anchored to bm.month if available
      yearly  — day_of_year / days_in_year
      custom  — (today − target.created_at.date()) /
                (target.target_date − target.created_at.date()), clamped [0, 1];
                returns None when target_date is not set or the span is zero
      None    — falls back to monthly using bm.month (or current calendar month)
    """
    today_wat = datetime.now(WAT).date()
    freq = target.frequency if target is not None else None

    if freq == "weekly":
        return (today_wat.weekday() + 1) / 7  # Mon=1/7 … Sun=7/7

    if freq == "yearly":
        days_in_year = 366 if calendar.isleap(today_wat.year) else 365
        return today_wat.timetuple().tm_yday / days_in_year

    if freq == "custom":
        if target is None or target.target_date is None:
            return None
        start = target.created_at.date()
        total_days = (target.target_date - start).days
        if total_days <= 0:
            return None
        elapsed = (today_wat - start).days
        return max(0.0, min(1.0, elapsed / total_days))

    # "monthly" or no target — anchor to bm.month, fall back to current month
    month_start = bm.month if bm is not None else today_wat.replace(day=1)
    days_in_month = calendar.monthrange(month_start.year, month_start.month)[1]
    days_elapsed = min((today_wat - month_start).days + 1, days_in_month)
    return max(0.0, days_elapsed / days_in_month)


def hydrate_context(
    tx: Transaction,
    cat: Category | None,
    bm: CategoryMonth | None,
    history: list[Transaction],
    target: CategoryTarget | None = None,
    currency: str = DEFAULT_CURRENCY,
    zone: tzinfo = WAT,
) -> dict:
    """
    Build the runtime context dict from ORM objects. Amounts render in the
    plan's ``currency``.

    Nested values are SimpleNamespace instances so that Python's
    ``str.format(**context)`` resolves ``{tx.time_display}``, ``{cat.name}``
    etc. via attribute access.

    ``cat`` and ``bm`` may be None for uncategorised transactions — all
    cat.* fields are set to None in that case.

    ``history`` is a list of Transaction rows from the look-back window.
    Each item is stored as a plain dict keyed by DSL fact leaf names so that
    count_where filter resolution works without further transformation.
    """
    # Times are on the user's clock: the time conditions (hour_range,
    # day_in…) read tx.dt, and templates show time_display, e.g. "3:45 PM".
    local_dt = _aware(tx.date).astimezone(zone)
    time_display = local_dt.strftime("%I:%M %p").lstrip("0") or "12:00 AM"

    tx_ns = SimpleNamespace(
        id=tx.id,
        amt=Money(tx.amount, currency),
        type=tx.type,  # "debit" | "credit"
        cid=tx.category_id,
        dt=local_dt.isoformat(),
        time_display=time_display,
    )

    cat_type = target.frequency if target is not None else None
    # time_pct is frequency-scoped; computable even without an active budget month
    time_pct = _budget_time_ratio(bm, target) if cat is not None else None

    if cat is not None and bm is not None and bm.assigned > 0:
        spent = abs(bm.activity)  # bm.activity is negative for net spending
        assigned = bm.assigned
        tx_abs = abs(tx.amount)
        cat_ns = SimpleNamespace(
            id=cat.id,
            name=cat.name,
            type=cat_type,
            amt=Money(assigned, currency),
            spent=Money(spent, currency),
            rem=Money(assigned - spent, currency),
            spend_pct=spent / assigned,
            tx_pct=tx_abs / assigned,
            time_pct=time_pct,
        )
    elif cat is not None:
        cat_ns = SimpleNamespace(
            id=cat.id,
            name=cat.name,
            type=cat_type,
            amt=None,
            spent=None,
            rem=None,
            spend_pct=None,
            tx_pct=None,
            time_pct=time_pct,
        )
    else:
        cat_ns = SimpleNamespace(
            id=None,
            name=None,
            type=None,
            amt=None,
            spent=None,
            rem=None,
            spend_pct=None,
            tx_pct=None,
            time_pct=None,
        )

    hist_ns = SimpleNamespace(
        txs=[
            {
                "cid": t.category_id,
                "amt": t.amount,
                "type": t.type,
                "dt": _aware(t.date).astimezone(zone).isoformat(),
            }
            for t in history
        ],
        match_count=0,  # written as a side effect by _count_where
    )

    return {"tx": tx_ns, "cat": cat_ns, "hist": hist_ns}


# =====================================================================
# 5. TEMPLATES
# =====================================================================


class MissingValue(Exception):
    """A template names a fact this transaction has no value for."""


class _Template(string.Formatter):
    def get_field(self, field_name: str, args: Any, kwargs: Any) -> Any:
        value, first = super().get_field(field_name, args, kwargs)
        if value is None:
            raise MissingValue(field_name)
        return value, first


def render(template: str, context: dict) -> str:
    """Fill in a template, as ``str.format(**context)`` does.

    Raises ``MissingValue`` for a fact that is None, such as ``cat.rem`` when
    nothing is assigned to the category, where ``str.format`` would write
    "None" or fail on the number format.
    """
    return _Template().vformat(template, (), context)


# =====================================================================
# 6. GID RATE-LIMIT SHORT-CIRCUIT
# =====================================================================


def _aware(moment: datetime) -> datetime:
    """A stored moment as an aware datetime; a naive one is UTC."""
    return moment if moment.tzinfo is not None else moment.replace(tzinfo=UTC)


def _today_str(zone: tzinfo = WAT) -> str:
    return datetime.now(zone).strftime("%Y-%m-%d")


def filter_rules_by_gid_rate_limit(
    rules: list[dict], user_id: str, fatigue_limit: int = DAILY_NUDGES, zone: tzinfo = WAT
) -> list[dict]:
    """
    Remove rules whose gid has already reached *fatigue_limit* fires
    today (on the user's clock, `zone`) for this user.

    Uses a single Redis MGET across all unique gids — one round trip regardless
    of how many rules are in the bucket.
    """
    if not rules:
        return rules

    from app.core.redis_client import get_redis

    today = _today_str(zone)
    gids = list(dict.fromkeys(r["gid"] for r in rules))  # ordered, deduped
    keys = [f"rl:nudge_gid:{user_id}:{gid}:{today}" for gid in gids]

    values: list[str | None] = get_redis().mget(keys)  # type: ignore[assignment]
    skip_gids = {gid for gid, v in zip(gids, values) if v is not None and int(v) >= fatigue_limit}

    if skip_gids:
        logger.debug(
            "GID rate-limit: skipping %d rule(s) for user=%s gids=%s (limit=%d)",
            sum(1 for r in rules if r["gid"] in skip_gids),
            user_id,
            skip_gids,
            fatigue_limit,
        )
        # Track suppressed rule hits for daily rollup metrics.
        record_suppressed_hits(
            [r["id"] for r in rules if r["gid"] in skip_gids and "id" in r],
            today,
            user_id=user_id,
        )

    return [r for r in rules if r["gid"] not in skip_gids]


def set_gid_rate_limit(user_id: str, gid: str, zone: tzinfo = WAT) -> None:
    """
    Increment the fire-count for this user+gid for the current calendar day
    on the user's clock.

    TTL is seconds to the user's midnight so the key self-expires without a
    cleanup job.  Minimum TTL is 1 second to avoid a zero-TTL error.
    """
    from app.core.redis_client import get_redis

    now_local = datetime.now(zone)
    today = now_local.strftime("%Y-%m-%d")
    key = f"rl:nudge_gid:{user_id}:{gid}:{today}"

    midnight = (now_local + timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
    ttl_seconds = max(1, int((midnight - now_local).total_seconds()))

    r = get_redis()
    r.incr(key)
    r.expire(key, ttl_seconds)


_METRICS_HIT_PREFIX = "nudge:hits:"
_METRICS_SUPPRESSED_PREFIX = "nudge:suppressed:"
_METRICS_USER_HIT_PREFIX = "nudge:uhits:"
_METRICS_USER_SUPPRESSED_PREFIX = "nudge:usup:"
_METRICS_TTL = 48 * 3600  # 48 hours — survives a missed rollup cycle


def record_rule_hit(rule_id: str, user_id: str | None = None, today: str | None = None) -> None:
    """Increment the delivered-hit counter for a rule on the current WAT day.

    When *user_id* is provided, also increments a per-user counter used for
    user-facing insights.
    """
    from app.core.redis_client import get_redis

    today = today or _today_str()
    r = get_redis()
    pipe = r.pipeline(transaction=False)

    key = f"{_METRICS_HIT_PREFIX}{rule_id}:{today}"
    pipe.incr(key)
    pipe.expire(key, _METRICS_TTL)

    if user_id:
        ukey = f"{_METRICS_USER_HIT_PREFIX}{user_id}:{rule_id}:{today}"
        pipe.incr(ukey)
        pipe.expire(ukey, _METRICS_TTL)

    pipe.execute()


def record_suppressed_hits(
    rule_ids: list[str], today: str | None = None, user_id: str | None = None
) -> None:
    """Increment suppressed counters for rules blocked by GID rate limit.

    Tracks counters when *user_id* is provided.
    """
    if not rule_ids:
        return
    from app.core.redis_client import get_redis

    today = today or _today_str()
    r = get_redis()
    pipe = r.pipeline(transaction=False)
    for rid in rule_ids:
        key = f"{_METRICS_SUPPRESSED_PREFIX}{rid}:{today}"
        pipe.incr(key)
        pipe.expire(key, _METRICS_TTL)
        if user_id:
            ukey = f"{_METRICS_USER_SUPPRESSED_PREFIX}{user_id}:{rid}:{today}"
            pipe.incr(ukey)
            pipe.expire(ukey, _METRICS_TTL)
    pipe.execute()


def get_rule_metrics_from_redis(rule_ids: list[str], date_str: str) -> dict[str, dict[str, int]]:
    """Read hit + suppressed counters for a list of rule IDs on a given date.

    Returns ``{rule_id: {"hits": N, "suppressed": M}}``.
    """
    if not rule_ids:
        return {}
    from app.core.redis_client import get_redis

    r = get_redis()
    hit_keys = [f"{_METRICS_HIT_PREFIX}{rid}:{date_str}" for rid in rule_ids]
    sup_keys = [f"{_METRICS_SUPPRESSED_PREFIX}{rid}:{date_str}" for rid in rule_ids]
    values: list[str | None] = r.mget(hit_keys + sup_keys)  # type: ignore[assignment]

    result: dict[str, dict[str, int]] = {}
    n = len(rule_ids)
    for i, rid in enumerate(rule_ids):
        hits = int(values[i] or 0)
        suppressed = int(values[n + i] or 0)
        result[rid] = {"hits": hits, "suppressed": suppressed}
    return result


def get_user_rule_metrics_from_redis(
    user_id: str, rule_ids: list[str], date_str: str
) -> dict[str, dict[str, int]]:
    """Read per-user hit + suppressed counters for a list of rule IDs on a date.

    Returns ``{rule_id: {"hits": N, "suppressed": M}}``.
    """
    if not rule_ids:
        return {}
    from app.core.redis_client import get_redis

    r = get_redis()
    hit_keys = [f"{_METRICS_USER_HIT_PREFIX}{user_id}:{rid}:{date_str}" for rid in rule_ids]
    sup_keys = [f"{_METRICS_USER_SUPPRESSED_PREFIX}{user_id}:{rid}:{date_str}" for rid in rule_ids]
    values: list[str | None] = r.mget(hit_keys + sup_keys)  # type: ignore[assignment]

    result: dict[str, dict[str, int]] = {}
    n = len(rule_ids)
    for i, rid in enumerate(rule_ids):
        hits = int(values[i] or 0)
        suppressed = int(values[n + i] or 0)
        if hits or suppressed:
            result[rid] = {"hits": hits, "suppressed": suppressed}
    return result


# =====================================================================
# 7. BATCH RUNNER
# =====================================================================


def in_last_days(txs: list[dict], days: int) -> list[dict]:
    """The ``hist.txs`` entries from the last ``days`` days: what a rule with
    that ``days_back`` counts, however far back the others look."""
    since = datetime.now(UTC) - timedelta(days=days)
    return [item for item in txs if _parse_dt(item["dt"]) >= since]


def run_dsl_rules(
    rules: list[dict],
    context: dict,
) -> list[tuple[dict, int]]:
    """
    Evaluate each rule in *rules* against the shared *context*.

    Returns a list of ``(matched_rule, match_count)`` pairs.

    ``match_count`` is the value written into ``context["hist"].match_count``
    by the ``count_where`` operator during that rule's evaluation (0 if
    ``count_where`` was not used).  Each rule starts with ``match_count = 0``
    so results are independent — the caller can restore the correct value
    before formatting each template::

        for rule, match_count in run_dsl_rules(rules, context):
            context["hist"].match_count = match_count
            message = render(template, context)

    Per-rule exceptions are caught and logged at WARNING level so a bad rule
    never blocks the evaluation of subsequent rules.
    """
    results: list[tuple[dict, int]] = []
    for rule in rules:
        if not rule.get("active", True):
            continue
        context["hist"].match_count = 0  # reset per-rule side effects
        try:
            if evaluate_rule(rule["conds"], context):
                results.append((rule, context["hist"].match_count))
        except Exception:
            logger.warning(
                "DSL evaluation failed for rule=%s — skipping",
                rule.get("slug", rule.get("id", "?")),
                exc_info=True,
            )
    return results
