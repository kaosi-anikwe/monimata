# Nudge DSL — System Reference

The nudge engine is MoniMata's server-side "Account Officer" — it evaluates
user transactions against a set of JSON-defined rules and sends contextual,
localised push notifications. Rules are written in a custom DSL stored as
JSONB in PostgreSQL, cached in Redis, and evaluated inside Celery workers.

No AI or external APIs are involved — the entire pipeline runs locally.

---

## Architecture Overview

```
[Inbound Transaction]
        │
        ▼
[Categorization Engine]
        │  sets event type: debit_cat / debit_uncat / credit_cat / credit_uncat
        ▼
[Celery Task: categorize_transactions]
        │  calls evaluate_transaction_nudges(db, tx)
        ▼
[Load active rules from Redis]        ←── cache:nudge_rules:{evt_type}
        │
        ▼
[GID rate-limit filter]                ←── Redis: rl:nudge_gid:{user}:{gid}:{date}
        │  drops groups that already hit fatigue_limit today
        ▼
[Hydrate context]                      ←── Single DB lookup: tx + category + budget + history
        │
        ▼
[DSL Evaluation Engine]                ←── evaluate_rule() recursion
        │
        ▼ (matched rules, highest priority first)
[Render random template]               ←── str.format(**context), first match only
        │
        ▼
[create_nudge()]                       ←── Persist row + send push (or queue for quiet hours);
                                           no push past the daily push limit
```

### Key components

| Module                             | Responsibility                                                                                                 |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `app/services/dsl_engine.py`       | Stateless core: operator registry, context hydration, recursive evaluator, GID rate-limit filter, batch runner |
| `app/services/nudge_engine.py`     | Orchestrator: loads rules from Redis, calls DSL engine, creates Nudge rows, sends push notifications           |
| `app/models/nudge_rule.py`         | SQLAlchemy model for `nudge_rules` table                                                                       |
| `app/schemas/nudge_rule.py`        | Pydantic validation for rule CRUD — rejects structurally invalid rules at the API boundary                     |
| `app/routers/admin_nudge_rules.py` | Admin CRUD endpoints for managing rules                                                                        |
| `app/core/redis_client.py`         | Rule cache: `load_rules_for_evt()`, `invalidate_and_rebuild()`, warm-up on startup                             |

---

## Rule Schema

Every rule is a single JSON object stored in the `nudge_rules` table:

```json
{
  "slug": "high_spend_pct",
  "title": "Budget Alert",
  "gid": "spend_alerts",
  "active": true,
  "evts": ["debit_cat"],
  "days_back": 7,
  "currency": "NGN",
  "conds": { ... },
  "action": { ... }
}
```

### Top-level fields

| Field       | Type       | Description                                                                                                                                    |
| ----------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `slug`      | `string`   | Unique identifier. Lowercase alphanumeric + underscores, 1–64 chars. Also used as `nudge_type` in the push payload.                            |
| `title`     | `string`   | Push notification title. Supports `{placeholder}` syntax (see Templates). Empty string falls back to a humanised slug.                         |
| `gid`       | `string`   | Group ID for rate-limit bucketing. Rules in the same group share a daily fire limit (controlled by the user's `fatigue_limit`).                |
| `active`    | `bool`     | Toggle. Inactive rules are ignored by the engine and excluded from the Redis cache.                                                            |
| `evts`      | `string[]` | Event types that trigger evaluation. One or more of: `debit_cat`, `debit_uncat`, `credit_cat`, `credit_uncat`.                                 |
| `days_back` | `int`      | How many days of historical transactions to load for `count_where` conditions. `0` = current transaction only. Max `90`.                       |
| `currency`  | `string`   | The ISO 4217 currency of the rule's money thresholds (default `NGN`). See Currencies.                                                          |
| `priority`  | `int`      | 0–100 (default 50). One transaction raises one nudge at most, from the matching rule with the highest priority. See One nudge per transaction. |
| `conds`     | `object`   | Root conditions block (see Conditions).                                                                                                        |
| `action`    | `object`   | Output definition (see Action).                                                                                                                |

---

## Conditions Block

The `conds` field is a recursive logical tree of conditions:

```json
{
  "op": "AND",
  "rules": [
    { "fact": "tx.amt", "op": "gte", "val": 50000000 },
    { "fact": "cat.spend_pct", "op": "gt", "val": 0.8 },
    {
      "op": "OR",
      "rules": [
        { "fact": "tx.dt", "op": "day_in", "val": ["FRI", "SAT", "SUN"] },
        { "fact": "tx.dt", "op": "hour_range", "val": [22, 4] }
      ]
    }
  ]
}
```

### Logical operators

- `"AND"` — all child rules must match
- `"OR"` — at least one child rule must match

Blocks can be nested to arbitrary depth. A child element with a `"rules"` key is treated as a nested block; otherwise it's a leaf condition.

### Leaf condition format

```json
{ "fact": "<dot-path>", "op": "<operator>", "val": <value> }
```

---

## Context Facts

Facts are dot-notated paths into the runtime context built by `hydrate_context()`. The context is a tree of `SimpleNamespace` objects so that `{tx.time_display}` resolves via attribute access in templates.

### Transaction (`tx.*`)

| Fact              | Type                   | Description                                                                                             |
| ----------------- | ---------------------- | ------------------------------------------------------------------------------------------------------- |
| `tx.amt`          | `Money` (int subclass) | Amount in milliunits (ADR 0006). Negative for debits. Renders in the plan's currency, e.g. `₦X,XXX.XX`. |
| `tx.type`         | `string`               | `"debit"` or `"credit"`                                                                                 |
| `tx.cid`          | `string \| None`       | Category ID (UUID)                                                                                      |
| `tx.dt`           | `string`               | ISO 8601 datetime string (used by temporal operators)                                                   |
| `tx.time_display` | `string`               | Human-readable WAT time, e.g. `"3:45 PM"`                                                               |
| `tx.id`           | `string`               | Transaction UUID                                                                                        |

### Category (`cat.*`)

All `None` when the transaction is uncategorised. When nothing is assigned to its category for the month, `amt`, `spent`, `rem`, `spend_pct` and `tx_pct` are `None`. `type` is `None` without a target. A condition on a fact that is `None` doesn't match.

| Fact            | Type             | Description                                                       |
| --------------- | ---------------- | ----------------------------------------------------------------- |
| `cat.name`      | `string`         | Category name, e.g. `"Food & Drinks"`                             |
| `cat.type`      | `string \| None` | Target frequency: `"weekly"`, `"monthly"`, `"yearly"`, `"custom"` |
| `cat.amt`       | `Money`          | Budget assigned for the period (milliunits)                       |
| `cat.spent`     | `Money`          | Absolute spending so far (milliunits)                             |
| `cat.rem`       | `Money`          | Budget remaining (milliunits)                                     |
| `cat.spend_pct` | `float`          | Spend ratio `0.0–1.0+` (can exceed 1.0 when over budget)          |
| `cat.tx_pct`    | `float`          | This transaction as a fraction of the budget                      |
| `cat.time_pct`  | `float`          | Fraction of the budget period elapsed (frequency-aware)           |
| `cat.id`        | `string`         | Category UUID                                                     |

### History (`hist.*`)

| Fact               | Type         | Description                                                                                 |
| ------------------ | ------------ | ------------------------------------------------------------------------------------------- |
| `hist.txs`         | `list[dict]` | Historical transactions within `days_back`. Each item has: `cid`, `amt`, `type`, `dt`       |
| `hist.match_count` | `int`        | Count of items matching a `count_where` filter. Written as a side effect during evaluation. |

---

## Operator Reference

### Scalar comparison

| Operator | Value type                 | Behaviour     |
| -------- | -------------------------- | ------------- |
| `eq`     | `string \| number \| bool` | `fact == val` |
| `neq`    | `string \| number \| bool` | `fact != val` |
| `gt`     | `number`                   | `fact > val`  |
| `lt`     | `number`                   | `fact < val`  |
| `gte`    | `number`                   | `fact >= val` |
| `lte`    | `number`                   | `fact <= val` |

### Temporal (operate on `tx.dt`)

| Operator     | Value type         | Behaviour                                                                      |
| ------------ | ------------------ | ------------------------------------------------------------------------------ |
| `day_in`     | `string[]`         | Weekday matches. Values: `MON`, `TUE`, `WED`, `THU`, `FRI`, `SAT`, `SUN`       |
| `dom_range`  | `[int, int]`       | Day-of-month within inclusive range (1–31). Start ≤ end.                       |
| `date_range` | `[string, string]` | Date within `YYYY-MM-DD` range (inclusive).                                    |
| `date_in`    | `string[]`         | Date matches any of the listed `YYYY-MM-DD` values.                            |
| `hour_in`    | `int[]`            | Hour (0–23) matches any listed value.                                          |
| `hour_range` | `[int, int]`       | Hour within range. **Supports overnight wrap**: `[22, 4]` matches 22:00–04:59. |

### Aggregate

| Operator      | Value type | Behaviour                                                                    |
| ------------- | ---------- | ---------------------------------------------------------------------------- |
| `count_where` | `object`   | Filters `hist.txs`, counts matches, compares against a threshold. See below. |

#### `count_where` config

```json
{
  "fact": "hist.txs",
  "op": "count_where",
  "val": {
    "filter": { "fact": "tx.cid", "op": "eq", "val": "curr.cid" },
    "cond": { "op": "gte", "val": 3 }
  }
}
```

- `filter.fact` — field on each history item to test. Valid: `tx.cid`, `tx.amt`, `tx.type`, `tx.dt`
- `filter.val` — value to compare against. The macro `"curr.cid"` resolves to the current transaction's category ID at runtime.
- `cond` — scalar comparison applied to the matched count.
- **Side effect**: writes the count to `hist.match_count` for use in templates.

---

## Action Block

```json
{
  "tmpls": {
    "formal": [
      "You've used {cat.spend_pct:.0%} of your {cat.name} budget. Only {cat.rem} left.",
      "Heads up — {cat.name} is at {cat.spend_pct:.0%}. {cat.rem} remaining this month."
    ],
    "pidgin": [
      "You don use {cat.spend_pct:.0%} of your {cat.name} money. Na only {cat.rem} remain."
    ]
  },
  "screen": "budget"
}
```

| Field    | Type     | Default      | Description                                                                                                                                                                                                  |
| -------- | -------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `tmpls`  | `object` | _(required)_ | Python format strings in each voice. `formal` is required; `pidgin` is optional and falls back to `formal`. The user picks the voice in their nudge settings; a random template in it is chosen at delivery. |
| `screen` | `string` | `"nudges"`   | Navigation target on press. One of: `transactions`, `transaction`, `budget`, `target`, `nudges`                                                                                                              |

### Template syntax

Templates use Python's `str.format()` with the hydrated context. Any fact from the context tree is available:

```
{tx.amt}            →  ₦50,000.00  (Money formats in the plan's currency)
{tx.time_display}   →  3:45 PM
{cat.name}          →  Food & Drinks
{cat.spend_pct:.0%} →  82%
{cat.rem}           →  ₦18,000.00
{hist.match_count}  →  5
```

All `cat.*` amount fields (`amt`, `spent`, `rem`) are `Money` instances — they render in the plan's currency (`₦X,XXX.XX` for naira) by default but support standard format specs when needed.

### Values a transaction doesn't have

A template that names a fact that is `None` (`{cat.rem}` when nothing is assigned to the category) is passed over for another of the rule's templates in the same voice. When none is left, or the title names such a fact, the rule sends nothing and the next match is used. So a rule about the budget either:

- asks for one in its conditions, with `{ "fact": "cat.spend_pct", "op": "gte", "val": 0 }`. This isn't a money fact, so the rule still runs in every currency; or
- has a template without budget figures as well.

A template that can't be rendered at all (a format that doesn't fit the value) is skipped the same way, with one line in the log naming the rule's slug.

---

## Currencies

Money facts (`tx.amt`, `cat.amt`, `cat.spent`, `cat.rem`, and a `count_where` filter on `tx.amt`) are milliunits of the plan's currency (ADR 0006), so a threshold means something only in one currency. A rule that compares any of them runs only for plans in the rule's `currency`; a rule that compares none (percentages, times, counts) runs for every plan. To nudge plans in another currency about amounts, write a copy of the rule in that currency.

## The user's clock

Quiet hours, the daily group limits, and the time conditions (`day_in`, `hour_range`, `dom_range`…, which read `tx.dt`) all follow the time zone of the user's most recently seen phone (`push_devices.time_zone`), Lagos when they have none. `{tx.time_display}` is on the same clock. Budget months stay on Lagos time (`app/core/clock.py`).

## GID Rate Limiting

Each user has a `fatigue_limit` (default 5, configurable 1–10) stored in `user.nudge_settings`. Rules sharing the same `gid` are rate-limited as a group per calendar day on the user's clock.

**Redis keys**: `rl:nudge_gid:{user_id}:{gid}:{YYYY-MM-DD}`

- Incremented each time a rule in the group fires
- TTL: seconds to the user's midnight (self-expiring)
- Checked in a single `MGET` round trip across all unique GIDs before evaluation begins

When a group hits its limit, all remaining rules in that group are **suppressed** — skipped entirely. Suppressed hits are tracked in separate Redis counters for admin metrics.

## One nudge per transaction

One transaction raises at most one nudge (Q98): of the rules that match, the one with the highest `priority` is kept, and rules of equal priority keep their cache order. The other matches count as suppressed in the metrics and don't use up their groups' daily limits. The seed rules take their priority from their group: `spend_alerts` 80, `budget_health` 70, `income` 50, `lifestyle_pacing` 40, `streaks` 20.

## Daily push limit

The same `fatigue_limit` also caps how many nudges are pushed in a day in all, on the user's clock (Redis key `rl:nudge_push:{user_id}:{YYYY-MM-DD}`, counted in `push_nudge`). A nudge past it is saved and listed on the Nudges page without a push. Nudges kept for after quiet hours count when they are pushed. Updates never count, nor does the evening nudge to review. The app calls the setting "Daily limit".

### Suggested GID groupings

| GID                | Use case                 | Example rules                                      |
| ------------------ | ------------------------ | -------------------------------------------------- |
| `spend_alerts`     | Budget usage warnings    | `high_spend_pct`, `over_budget`, `large_single_tx` |
| `income`           | Credit notifications     | `salary_received`, `large_credit`                  |
| `lifestyle_pacing` | Spending pattern nudges  | `weekend_groove_check`, `late_night_spending`      |
| `streaks`          | Engagement encouragement | `no_spend_streak`, `savings_milestone`             |
| `budget_health`    | Budget tracking          | `category_underspend`, `month_end_review`          |

---

## Quiet Hours

Users configure quiet hours in `nudge_settings` (e.g. `"quiet_hours_start": "23:00"`, `"quiet_hours_end": "07:00"`, on the user's clock). Quiet hours hold back only the push: the nudge is listed in the app at once. During quiet hours:

1. `create_nudge()` sets `delivered_at = NULL` (queued)
2. The `deliver_queued_nudges` Celery beat task runs every 10 minutes
3. It checks each user's quiet hours — if the window has ended, it delivers queued nudges
4. Delivery includes the full push notification with context

---

## Redis Caching

Rules are cached in Redis as JSON arrays keyed by event type:

```
cache:nudge_rules:debit_cat    → [{"id": "...", "slug": "high_spend_pct", ...}, ...]
cache:nudge_rules:debit_uncat  → [...]
cache:nudge_rules:credit_cat   → [...]
cache:nudge_rules:credit_uncat → [...]
```

- **No TTL** — keys live until explicitly rebuilt
- **Rebuilt on every admin write** (create, update, toggle, delete) via `invalidate_and_rebuild()`
- **Warmed on FastAPI startup** via `warm_nudge_rule_cache()`
- **Self-healing on cache miss** — `load_rules_for_evt()` rebuilds from DB if the key is missing

---

## Metrics

Two tiers of Redis counters track rule performance:

| Counter             | Key pattern                              | Purpose                         |
| ------------------- | ---------------------------------------- | ------------------------------- |
| Global hits         | `nudge:hits:{rule_id}:{date}`            | Total fires across all users    |
| Global suppressed   | `nudge:suppressed:{rule_id}:{date}`      | Fires blocked by GID rate limit |
| Per-user hits       | `nudge:uhits:{user_id}:{rule_id}:{date}` | User-level fire count           |
| Per-user suppressed | `nudge:usup:{user_id}:{rule_id}:{date}`  | User-level suppression count    |

All counters have a 48-hour TTL. The `roll_up_nudge_stats` beat task (00:15 WAT daily) persists them to the `nudge_stats` table for long-term querying.

---

## Admin API

Rules are written in the auth hub's admin console (`monimata-admin`), which owns these endpoints and rebuilds the rule cache on every write; this API owns the `nudge_rules` table and the engine. All endpoints require the `admin` role. Base path: `/admin/nudge-rules`

| Method   | Path                | Description                                         |
| -------- | ------------------- | --------------------------------------------------- |
| `GET`    | `/`                 | Paginated list. Filters: `?active=`, `?gid=`, `?q=` |
| `GET`    | `/groups`           | List all GIDs with rule/active counts               |
| `GET`    | `/groups/{gid}`     | All rules in a group                                |
| `GET`    | `/stats/summary`    | Aggregated stats for all rules over N days          |
| `GET`    | `/{rule_id}`        | Single rule                                         |
| `POST`   | `/`                 | Create a rule                                       |
| `PUT`    | `/{rule_id}`        | Update a rule (partial)                             |
| `PATCH`  | `/{rule_id}/toggle` | Toggle active/inactive                              |
| `DELETE` | `/{rule_id}`        | Hard delete                                         |
| `GET`    | `/{rule_id}/stats`  | Daily stats for a single rule                       |

---

## Nudges and updates

The `nudges` table holds two kinds of row. **Nudges** (`trigger_type = "nudge"`) come from these rules. **Updates** (every other `trigger_type`: statements, receipts, bank alerts that need the user, an AI key that stopped working) are MoniMata's operational messages, written in `app/services/update_copy.py` in both voices. Updates are never rate-limited. In `nudge_settings`, `enabled` turns Nudges off, and `updates_push` stops only the push for updates (they are still listed). The app lists the two kinds on separate tabs of the Nudges page.

Every row has the `plan_id` of the plan it is about, or none for updates about the account itself.

Two things are neither:

- **A transaction's push** (`app/services/transaction_push.py`) has no row: the transaction itself is the record. It has a switch of its own, `transactions_push`.
- **The evening nudge to review** (`app/services/review_nudge.py`) is a nudge no rule sends. At 19:00 on the user's clock, once a day at most, it says how many transactions wait in Review and names a running Streak. It isn't sent on a day that already counts for the Streak, and is pushed whatever the daily limit. It stops after three evenings without an answer, until the user next reviews something.

## Push Data Shape

Pushes go to every phone in the user's `push_devices` (the app registers its phone with `PUT /devices` at sign-in and removes it with `DELETE /devices/{token}` at sign-out, when it also gives up its push token). Android shows them in the `nudges`, `updates` or `transactions` channel. A phone that hides amounts (`hide_amounts` on `PUT /devices`) gets the text without them. When a nudge fires, the push notification `data` payload contains the **full nudge context** plus canonical routing fields:

```json
{
  "trigger_type": "nudge",
  "kind": "nudge",
  "nudge_id": "abc-123",
  "user_id": "user-1",
  "plan_id": "plan-1",
  "nudge_type": "high_spend_pct",
  "screen": "budget",
  "slug": "high_spend_pct",
  "gid": "spend_alerts",
  "evt_type": "debit_cat",
  "transaction_id": "tx-789",
  "category_id": "cat-456",
  "category_name": "Food & Drinks",
  "amount": -45000000,
  "currency": "NGN",
  "match_count": 5,
  "spend_pct": 0.82,
  "budget_amount": 100000000,
  "budget_remaining": 18000000
}
```

The client can render a rich nudge card immediately from the push data — no follow-up `GET` required. The same context is also available via `GET /nudges?kind=nudge|update` for the in-app list. The app ignores a push whose `user_id` isn't the signed-in user's.

An update about alerts waiting for an account has `held_key`, the key of their group in `GET /alerts/held`, and opens on placing them.

### A transaction's push

```json
{
  "kind": "transaction",
  "tag": "transaction-tx-789",
  "user_id": "user-1",
  "plan_id": "plan-1",
  "screen": "transaction",
  "transaction_id": "tx-789",
  "account_id": "acc-1",
  "category_id": "cat-456"
}
```

`category_id` is where the push says the transaction was filed, which is what Confirm files it under. `screen` is `review` when it has a question only Review can ask (a transfer, a refund, a duplicate), and `transaction_id` is then the card to open on. An iPhone's also has `confirm_pass` when it can be confirmed: Confirm sends it to `POST /pushes/confirm`, which files that one transaction for a week, without a sign-in. The buttons are a set the app knows, sent as `categoryId`:

| Set          | Buttons         | For                                                       |
| ------------ | --------------- | --------------------------------------------------------- |
| `tx_confirm` | Confirm, Change | A prediction                                              |
| `tx_choose`  | Choose category | Spending with no category                                 |
| `tx_change`  | Change          | One filed by the user's own rule, or a bank charge        |
| `tx_assign`  | Assign          | Income                                                    |
| none         |                 | One with a question, a transfer, the morning's summary    |

Pushes about one account stack together (`threadId`). What comes in during quiet hours waits in `waiting_pushes` and goes out as one push when they end, with no `transaction_id`: `screen` is `review` or `transactions`.

Every member of the plan gets a bank alert's push, whoever forwarded it. Each has a `tag` in its data, `transaction-<id>`, and is written down in `sent_pushes`. Once any member acts on the transaction, the `withdraw_pushes` task sends the phones that have it one that shows nothing, and the app's native code takes them off, open or closed:

```json
{ "kind": "withdraw", "tags": ["transaction-tx-789"] }
```

An iPhone gets it as a background push, which iOS can delay, and holds back when the user has swiped the app away.

On Android, `apps/mobile/modules/android-pushes` has expo-notifications draw every push. While the app isn't on screen Firebase would draw it instead, with no buttons and no stacking.

---

## Validation

All rule input is validated by Pydantic at the API boundary (`NudgeRuleCreate` / `NudgeRuleUpdate`). The validation catches:

- Unknown fact paths (must be in `VALID_FACTS`)
- Invalid operator/fact combinations (e.g. `count_where` only works with `hist.txs`)
- Wrong value types for each operator
- Unknown template placeholders (must be in `VALID_TEMPLATE_KEYS`)
- Invalid `count_where` config structure
- Invalid screen targets
- Templates without a formal voice, or with unknown placeholders in either voice
- Unknown currencies
- Malformed slug/gid identifiers

A structurally invalid rule cannot reach the database.

---

## Complete Examples

### Example 1: High spending alert

Fire when a categorised debit pushes budget usage past 80%:

```json
{
  "slug": "high_spend_pct",
  "title": "Budget Alert",
  "gid": "spend_alerts",
  "active": true,
  "evts": ["debit_cat"],
  "days_back": 0,
  "conds": {
    "op": "AND",
    "rules": [
      { "fact": "cat.spend_pct", "op": "gte", "val": 0.8 },
      { "fact": "cat.spend_pct", "op": "lt", "val": 1.0 }
    ]
  },
  "action": {
    "tmpls": {
      "formal": [
        "You've used {cat.spend_pct:.0%} of your {cat.name} budget. Only {cat.rem} left this month.",
        "Heads up — {cat.name} is at {cat.spend_pct:.0%}. {cat.rem} remaining. Plan wisely!"
      ]
    },
    "screen": "budget"
  }
}
```

### Example 2: Over-budget warning

Fire when spending exceeds the assigned budget:

```json
{
  "slug": "over_budget",
  "title": "Over Budget ⚠️",
  "gid": "spend_alerts",
  "active": true,
  "evts": ["debit_cat"],
  "days_back": 0,
  "conds": {
    "op": "AND",
    "rules": [{ "fact": "cat.spend_pct", "op": "gte", "val": 1.0 }]
  },
  "action": {
    "tmpls": {
      "formal": [
        "Your {cat.name} budget is fully used up. You've spent {cat.spent} out of {cat.amt}.",
        "{cat.name} budget exceeded! {cat.spent} spent against {cat.amt} assigned."
      ]
    },
    "screen": "budget"
  }
}
```

### Example 3: Large single transaction

Fire on any debit over ₦50,000:

```json
{
  "slug": "large_single_tx",
  "title": "Large Transaction",
  "gid": "spend_alerts",
  "active": true,
  "evts": ["debit_cat", "debit_uncat"],
  "days_back": 0,
  "conds": {
    "op": "AND",
    "rules": [{ "fact": "tx.amt", "op": "lte", "val": -50000000 }]
  },
  "action": {
    "tmpls": {
      "formal": [
        "That's a big one — {tx.amt} just went out. Make sure it's planned for.",
        "{tx.amt} debit recorded. That's a significant expense — check your budget."
      ]
    },
    "screen": "transactions"
  }
}
```

> **Note**: Amounts are milliunits (ADR 0006) and debits are negative, so `tx.amt lte -50000000` means "amount is ₦50,000 or more". Thresholds are absolute, so a rule written for naira means something else in a plan with another currency.

### Example 4: Weekend late-night spending with history

Fire on weekend nights (Fri–Sun, 10 PM–4 AM) when the user has already made 2+ transactions in the same category this week and the budget is over 80% used:

```json
{
  "slug": "weekend_groove_check",
  "title": "Weekend Check-In",
  "gid": "lifestyle_pacing",
  "active": true,
  "evts": ["debit_cat"],
  "days_back": 7,
  "conds": {
    "op": "AND",
    "rules": [
      { "fact": "tx.dt", "op": "day_in", "val": ["FRI", "SAT", "SUN"] },
      { "fact": "tx.dt", "op": "hour_range", "val": [22, 4] },
      { "fact": "cat.spend_pct", "op": "gt", "val": 0.8 },
      {
        "fact": "hist.txs",
        "op": "count_where",
        "val": {
          "filter": { "fact": "tx.cid", "op": "eq", "val": "curr.cid" },
          "cond": { "op": "gte", "val": 2 }
        }
      }
    ]
  },
  "action": {
    "tmpls": {
      "formal": [
        "It's {tx.time_display} on a weekend and your {cat.name} budget is {cat.spend_pct:.0%} gone. {hist.match_count} transactions this week. Only {cat.rem} left.",
        "Chairman, {hist.match_count} swipes in {cat.name} this week and it's {tx.time_display}! {cat.rem} remaining. Sleep on it?"
      ]
    },
    "screen": "budget"
  }
}
```

### Example 5: Salary received

Fire on a large credit (over ₦100,000) to a categorised account:

```json
{
  "slug": "salary_received",
  "title": "💰 Income Received",
  "gid": "income",
  "active": true,
  "evts": ["credit_cat"],
  "days_back": 0,
  "conds": {
    "op": "AND",
    "rules": [{ "fact": "tx.amt", "op": "gte", "val": 100000000 }]
  },
  "action": {
    "tmpls": {
      "formal": [
        "{tx.amt} just landed! Time to assign it to your budget categories.",
        "Income alert: {tx.amt} received. Head to your budget to allocate it."
      ]
    },
    "screen": "budget"
  }
}
```

### Example 6: End-of-month budget review

Fire on the last 3 days of the month when the time period is almost over:

```json
{
  "slug": "month_end_review",
  "title": "Month-End Review",
  "gid": "budget_health",
  "active": true,
  "evts": ["debit_cat"],
  "days_back": 0,
  "conds": {
    "op": "AND",
    "rules": [
      { "fact": "tx.dt", "op": "dom_range", "val": [28, 31] },
      { "fact": "cat.time_pct", "op": "gte", "val": 0.9 },
      { "fact": "cat.spend_pct", "op": "gte", "val": 0 }
    ]
  },
  "action": {
    "tmpls": {
      "formal": [
        "Month's almost over. You have {cat.rem} left in {cat.name}. How are you finishing?",
        "Only a few days left this month. {cat.name}: {cat.rem} remaining out of {cat.amt}."
      ]
    },
    "screen": "budget"
  }
}
```

### Example 7: Transaction as a large chunk of budget

Fire when a single transaction uses more than 30% of the category's budget:

```json
{
  "slug": "big_chunk_tx",
  "title": "Big Spend",
  "gid": "spend_alerts",
  "active": true,
  "evts": ["debit_cat"],
  "days_back": 0,
  "conds": {
    "op": "AND",
    "rules": [{ "fact": "cat.tx_pct", "op": "gte", "val": 0.3 }]
  },
  "action": {
    "tmpls": {
      "formal": [
        "That {tx.amt} transaction is {cat.tx_pct:.0%} of your entire {cat.name} budget in one go.",
        "One transaction, {cat.tx_pct:.0%} of your {cat.name} budget. {cat.rem} left after this."
      ]
    },
    "screen": "budget"
  }
}
```

---

## Creating a Rule via the API

```bash
curl -X POST https://api.monimata.com/admin/nudge-rules \
  -H "Authorization: Bearer <ADMIN_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "slug": "high_spend_pct",
    "title": "Budget Alert",
    "gid": "spend_alerts",
    "active": true,
    "evts": ["debit_cat"],
    "days_back": 0,
    "conds": {
      "op": "AND",
      "rules": [
        { "fact": "cat.spend_pct", "op": "gte", "val": 0.8 }
      ]
    },
    "action": {
      "tmpls": {
        "formal": ["Your {cat.name} budget is at {cat.spend_pct:.0%}. Only {cat.rem} left."],
        "pidgin": ["Your {cat.name} don reach {cat.spend_pct:.0%}. Na only {cat.rem} remain."]
      },
      "screen": "budget"
    }
  }'
```

The rule is immediately validated, persisted, and cached in Redis. It starts evaluating on the next inbound transaction.

---

## Evaluation Flow in Detail

When `categorize_transactions` finishes processing a transaction:

1. **Event typing** — `_get_event_type(tx)` maps the transaction to one of four event buckets based on type (debit/credit) and whether it has a category.

2. **Rule loading** — `load_rules_for_evt(evt_type)` reads the pre-cached rule array from Redis. On a cache miss, it falls back to a DB query and rebuilds the cache. Rules whose money thresholds are in another currency than the plan's are dropped.

3. **GID rate-limit filtering** — `filter_rules_by_gid_rate_limit(rules, user_id, fatigue_limit)` does a single `MGET` across all unique GIDs to check fire counts. Rules in groups that have hit the limit are dropped. Suppressed hits are recorded in Redis for metrics.

4. **History loading** — If any surviving rule needs historical context (`days_back > 0`), a single query fetches all transactions within the largest lookback window. Each rule then counts only its own `days_back` of them.

5. **Context hydration** — `hydrate_context(tx, cat, bm, history, target)` builds the runtime context tree with all computed fields (spend ratios, time ratios, Money formatting in the plan's currency, etc.).

6. **Batch evaluation** — `run_dsl_rules(rules, context)` iterates each rule, resets `hist.match_count` per-rule, and calls `evaluate_rule()` recursively on the conditions tree.

7. **Template rendering** — The matches are ranked by `priority`, and for the first one with words for this transaction, a random template in the user's voice from `action.tmpls` is chosen and filled in (`render()`).

8. **Nudge creation** — `create_nudge()` persists the Nudge row with the enriched context, then either sends a push immediately (unless the daily push limit is used up) or queues it for quiet-hour delivery.

9. **Rate-limit bookkeeping** — The GID counter is incremented and a rule-hit metric is recorded in Redis; the other matches are recorded as suppressed.
