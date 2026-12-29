# MoniMata — Backend API

> **FastAPI service powering MoniMata's zero-based budgeting engine, transaction ingestion pipeline, and AI categorisation stack.**

For a product overview, architecture diagram, and monorepo setup instructions, see the [root README](../../README.md).

---

## Table of Contents

1. [Service Overview](#1-service-overview)
2. [Project Layout](#2-project-layout)
3. [Local Development](#3-local-development)
4. [Authentication & Security](#4-authentication--security)
   - [Plans and membership](#plans-and-membership)
5. [Transaction Ingestion](#5-transaction-ingestion)
6. [Categorisation Pipeline](#6-categorisation-pipeline)
7. [Zero-Based Budget Engine](#7-zero-based-budget-engine)
8. [Background Workers](#8-background-workers)
9. [Real-Time Events](#9-real-time-events)
10. [Nudge Engine](#10-nudge-engine)
11. [Adding a Bank](#11-adding-a-bank)
12. [Database Migrations](#12-database-migrations)
13. [Code Quality](#13-code-quality)

---

## 1. Service Overview

The backend is a single **FastAPI** application. It owns:

- The PostgreSQL financial ledger (source of truth for all transactions and budget state)
- Plans: the budget a user works in, which can be shared with other users (ADR 0005)
- Three transaction ingestion channels (email webhook, statement PDF upload, receipt image/PDF upload)
- A five-tier automated categorisation pipeline
- The full zero-based budgeting engine (TBB, carry-forward, targets, overspend mitigation, reconciliation)
- A Celery worker pool for all async heavy work (parsing, categorising, nudge delivery)
- A WebSocket endpoint for pushing real-time delta events to connected mobile clients

All money is stored as integer **milliunits** (`BIGINT`), thousandths of the plan's currency (ADR 0006). ₦150.00 → `150000`. Floats never touch the ledger.

---

## 2. Project Layout

```
apps/api/
├── alembic/
│   └── versions/           # Alembic migrations, <revision>_<description>.py
├── app/
│   ├── main.py             # FastAPI factory: router includes, middleware, Sentry, event listeners
│   ├── core/
│   │   ├── config.py       # Pydantic Settings — all env vars live here
│   │   ├── database.py     # SQLAlchemy engine + SessionLocal
│   │   ├── deps.py         # FastAPI dependency injectors (get_db, get_current_user)
│   │   ├── limiter.py      # SlowAPI rate-limit instance
│   │   ├── redis_client.py # Shared Redis connection helper
│   │   ├── security.py     # RS256 JWT verification, AES-256-GCM PII encryption
│   │   └── sentry.py       # Error reports, without users' data
│   ├── models/             # SQLAlchemy ORM models (one file per domain entity)
│   ├── routers/            # FastAPI routers (one file per URL prefix)
│   ├── schemas/            # Pydantic request/response schemas
│   ├── services/
│   │   ├── budget_engine.py        # Activity, Available, Ready to Assign: calculated on read
│   │   ├── budget_logic.py         # Month helpers, required_this_month, category seeding
│   │   ├── nudge_engine.py         # Nudge trigger evaluation, quiet hours, fatigue limits
│   │   ├── push_service.py         # Expo push notification delivery
│   │   ├── email.py                # Transactional email (registration, alerts)
│   │   ├── ai_filing.py            # The last categorisation tier: the user's own AI key
│   │   ├── llm.py                  # Calling the AI providers
│   │   ├── categorization/
│   │   │   ├── kinds.py            # Category Kinds: what a category is for, whatever it's called
│   │   │   ├── merchants.py        # Reading a description: its merchant, bank charges, reversals
│   │   │   ├── rules.py            # The user's rules, worked out from their choices
│   │   │   ├── pipeline.py         # The tiers, suggestions, money in
│   │   │   ├── embeddings.py       # all-MiniLM-L6-v2 vector embeddings helper
│   │   │   ├── scoring.py          # Heuristic scoring engine
│   │   │   └── global_merchants.json  # The merchant list: text → kind and display name
│   │   ├── shared_files.py         # Receipts and statements shared from other apps
│   │   ├── passes.py               # What stands in for a sign-in: Confirm on a push, sharing a file
│   │   ├── review.py               # What waits in Review, and the answers to it
│   │   ├── review_undo.py          # Putting an answer back as it was
│   │   └── ingestion/
│   │       ├── base.py             # ParsedTransaction + Parser Protocols
│   │       ├── registry.py         # Bank registry, iter_email_parsers() etc.
│   │       ├── _utils.py           # Shared helpers (amount parsing, date normalisation)
│   │       ├── channels/           # Per-channel dispatch (email, statement, receipt)
│   │       └── banks/              # Per-bank parser implementations
│   └── worker/
│       ├── celery_app.py       # Celery application instance + config
│       ├── beat_schedule.py    # Celery Beat periodic task schedule
│       └── tasks.py            # All Celery task definitions
├── keys/                   # RS256 PEM key files (never committed)
├── logs/                   # Rotating log output
├── alembic.ini
├── pyproject.toml          # Python dependencies (managed with uv)
└── dev-start.sh            # Convenience script: start API + worker + beat together
```

---

## 3. Local Development

### Prerequisites

- Python 3.11+
- PostgreSQL 16+ with the [pgvector](https://github.com/pgvector/pgvector) extension (`CREATE EXTENSION vector`)
- Redis 7+
- Tesseract 4+ (`sudo apt install tesseract-ocr`) — receipt image OCR

#### PostgreSQL setup

The API uses PostgreSQL-specific types (`JSONB`, `ARRAY`, `UUID`) and the `pgvector` extension for embedding-based transaction categorisation. SQLite is **not** supported.

```bash
# Install pgvector (Ubuntu/Debian)
sudo apt install postgresql-16-pgvector

# Or on macOS with Homebrew
brew install pgvector

# Enable the extension in your database
psql -d monimata -c "CREATE EXTENSION IF NOT EXISTS vector"
```

### Setup

```bash
cd apps/api

# Install dependencies and create .venv
uv sync

# Activate
source .venv/bin/activate

# Copy and populate environment variables
cp .env.example .env
# Required: DATABASE_URL, REDIS_URL, JWT_PUBLIC_KEY,
#           AES_ENCRYPTION_KEY, BANK_ALERT_WEBHOOK_SECRET

# Generate AES encryption key (copy into .env as AES_ENCRYPTION_KEY)
python -c "import secrets; print(secrets.token_hex(32))"

# Run migrations
alembic upgrade head

# Start all four processes (use dev-start.sh or separate terminals)
uvicorn app.main:app --reload --port 8000
celery -A app.worker.celery_app worker -Q default,celery --loglevel=info
celery -A app.worker.celery_app beat -l info
```

The interactive API docs are at `http://localhost:8000/docs`.

### Running with Docker

[`docker-compose.yml`](docker-compose.yml) runs the API in a container next to the auth hub (the private admin gateway), sharing the hub's Postgres and Redis. They have to be shared: the hub owns the `users` table, seeds a new user's categories and keeps the token blocklist that this API checks.

1. Start the hub's stack (`docker compose up -d --build` in its repo). Its Postgres must be the `pgvector/pgvector:pg16` image.
2. Create `apps/api/.env` from `.env.example`. While the hub signs tokens with HS256 (no `JWT_PRIVATE_KEY`), set `SECRET_KEY` to the hub's `SECRET_KEY` so this API accepts its tokens. Generate `AES_ENCRYPTION_KEY`, `FERNET_KEY` and `BANK_ALERT_WEBHOOK_SECRET` with the commands in that file.
3. From `apps/api`:

```bash
docker compose up --build                     # API on http://localhost:8000
docker compose --profile worker up --build    # plus the Celery worker and beat
```

- **Database:** the container runs `alembic upgrade head` on start, after waiting for the hub to create `users` ([`scripts/wait_for_users.py`](scripts/wait_for_users.py)), then [`scripts/refresh_merchants.py`](scripts/refresh_merchants.py). The hub owns that table; the API's tables refer to it. A database made before migrations were committed (by the old `create_tables` script) is already at the first two revisions: mark it once with `docker compose exec api uv run alembic stamp c06ab866a5ea`.
- **Images:** the API runs a light image built with `EMBEDDINGS=false`, without PyTorch or the embedding model, because only the Celery worker loads the model. The worker image is the full production build, about 2 GB larger. PyTorch is its CPU build (`tool.uv.sources` in `pyproject.toml`), because the servers have no GPU.
- **Code changes:** `app/` is mounted into the container and uvicorn reloads on change.
- **The phone:** for a development build on a USB-connected Android device, `adb reverse tcp:8000 tcp:8000` and `adb reverse tcp:8001 tcp:8001` make the API and the hub reachable at `localhost`.
- **Overrides:** `API_PORT`, `HUB_NETWORK` (default `monimata-admin_default`), `API_DATABASE_URL` and `API_REDIS_URL`.

### Key environment variables

| Variable                    | Description                                                        |
| --------------------------- | ------------------------------------------------------------------ |
| `DATABASE_URL`              | `postgresql://user:pass@host/db`                                   |
| `REDIS_URL`                 | `redis://localhost:6379/0`                                         |
| `JWT_PUBLIC_KEY`            | RS256 public key PEM (verifies tokens minted by admin gateway)     |
| `AES_ENCRYPTION_KEY`        | 64-char hex string — encrypts bank account numbers at rest         |
| `BANK_ALERT_WEBHOOK_SECRET` | Shared secret matched against `X-MoniMata-Secret` on every webhook |
| `FERNET_KEY`                | Encrypts the users' own AI keys at rest                            |
| `SENTRY_DSN`                | Leave empty to disable Sentry in dev                               |
| `UMAMI_WEBSITE_ID` | The app's website in Umami. Leave empty in dev, so nothing is counted |

---

## 4. Authentication & Security

### Token flow

Access tokens are **RS256 JWTs** with a 15-minute lifetime minted by the admin gateway. This API verifies them using the corresponding **public key only**. Clients send tokens in the `Authorization: Bearer <token>` header. On expiry the client exchanges a 7-day **rotating refresh token** directly with the admin gateway for a new pair.

`app/core/security.py` owns the verification primitives:

- **JWT verification** — `python-jose`, RS256 public key only. An HS256 secret falls back for local dev when no PEM key is configured.
- **PII encryption** — AES-256-GCM via `cryptography`. Bank account numbers are encrypted at the service boundary before persisting and decrypted in-memory only when a parser needs to match a statement to an account. Only the last 4 digits are ever returned to the mobile client.

### Plans and membership

Budget data belongs to a **plan**, not a user (ADR 0005): accounts, transactions, categories and groups, assignments (`budget_months`), recurring rules and learned category rules all carry `plan_id`. A user reaches a plan through `plan_members` (role `owner` or `member`); a plan can have several members, and a user can be in several plans. Transactions also record `created_by`, the member who entered them.

| Routes                                                                                                                                 | Scope                                                                                                        |
| -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `GET/POST /plans`, `GET/PATCH/DELETE /plans/{plan_id}`                                                                                 | The user's plans. `POST` creates a plan: from the onboarding answers when given (they aren't kept), with the categories another of the user's plans shows (`categories_from`), or with the default ones. Renaming, changing the currency (only before the first transaction) and deleting are for the owner|
| `GET /plans/{plan_id}/export`, `POST /plans/{plan_id}/fresh-start` | The plan's transactions as a CSV, for any member; and starting it again from what its accounts hold, for the owner |
| `GET /plans/{plan_id}/together`, `POST .../invites`, `DELETE .../invites/{id}`, `DELETE .../members/{user_id}`, `POST .../owner` | Who shares a plan (`app/services/together.py`). Inviting, cancelling, removing and handing over are for the owner; any other member can remove themselves. They work while the plan is locked, apart from inviting |
| `GET /invites/{code}`, `POST /invites/{code}/accept` | What an invite is for, readable without an account, and joining, which needs no subscription |
| `POST /plan-templates`                                                                                                                 | The starter plan a set of onboarding answers builds, shown before sign-up. Public, 30 a minute per address   |
| `POST /counts/onboarding` | Counts how far people get in onboarding, where they heard of MoniMata and their goals, in our own Umami (`app/services/umami.py`). Public, anonymous, and saves nothing. 60 a minute per address |
| `/plans/{plan_id}/accounts`, `/transactions`, `/budget`, `/categories`, `/category-groups`, `/reports`, `/uploads` | One plan's data                                                                                                                  |
| `/accounts/supported-banks`, `/accounts/gmail-filter`, `/nudges`, `/streak`, `/ai`, `/webhooks`         | The user, across plans                                                                                       |
| `GET /help`, `/help/articles/{slug}` | Videos, guides, posts and answers from Sanity, as blocks the app can draw (`app/services/help.py`). Public: the website has the same articles, and its links open the app |

Every plan-scoped route depends on `get_current_plan` (`app/core/deps.py`). It answers 404 when the user isn't a member, so other users' plan ids can't be probed. The API creates plans; the auth hub only creates users, so a new account has no plan until the app calls `POST /plans`. Bank-alert emails go to the user's account with the matching last four digits in any plan they belong to, and to one they added themselves before another member's.

A plan is covered by its owner's subscription. `get_current_plan` answers 402 when that has ended, for every member. `get_plan_of_member` doesn't ask, for what a locked plan still allows: exporting, leaving and handing over. `require_own_access` guards creating a plan. An owner can share with three people (`MAX_PEOPLE`), counted once each over all their plans, invites that are still open included. An account is open in one plan at a time (`app/services/accounts.py`).

MoniMata also stops working by itself in a plan that isn't covered: `running` and `running_plan_ids` in `app/services/plans.py` are the rule, with an hour's margin (`LAPSE_MARGIN`) in case word of a renewal is late. Forwarded alerts and statements are skipped, neither recorded nor held, and there are no transaction pushes, nudges, "gone quiet" Updates or AI filing. Repeats are still added. Use `member_plan_ids` only to look at every plan someone belongs to, and `running_plan_ids` for anything done on their behalf.

### Webhook authentication

The bank-alert webhook (`POST /webhooks/bank-alerts`) verifies `X-MoniMata-Secret` using `hmac.compare_digest` (constant-time) before any parsing occurs. Requests without a valid secret return 401 immediately. An email for someone with no running plan and no subscription is answered `{"status": "skipped", "reason": "no_access"}` without being read, apart from Gmail's own request to confirm forwarding.

---

## 5. Transaction Ingestion

### The three channels

Transactions enter MoniMata through three independent channels. Alerts and statements produce the same `ParsedTransaction` dataclass and go through the same matching and categorisation. A receipt fills in the app's form instead, and the user saves it.

| Channel                 | Endpoint                             | How it arrives                                                                  |
| ----------------------- | ------------------------------------ | ------------------------------------------------------------------------------- |
| **Email alert**         | `POST /webhooks/bank-alerts`         | Bank alert email forwarded by Cloudflare Worker → postal-mime → HTTP POST       |
| **Statement PDF**       | `POST /plans/{id}/uploads/statement` | User uploads PDF in the app; dispatched to `process_bank_statement` Celery task |
| **Receipt image / PDF** | `POST /plans/{id}/uploads/receipt`   | Read while the user waits; they check it and save it as a transaction           |
| **From another app**    | `POST /shared-files`                 | A receipt or statement shared to MoniMata; read by the `read_shared_file` task  |

**Shared files.** The phone's own code sends them, without opening the app, so there's no sign-in. It sends an upload pass instead (`X-Upload-Pass`), which the app gets from `POST /shared-files/pass` each time it opens. A pass allows this one route, for 90 days (`app/services/passes.py`). `app/services/shared_files.py` works out which it is, a receipt or a statement, and whose account it's for among all the user's plans. Nobody checks a shared receipt, so its transaction is added as a bank alert's is, and a push says how it went. That push goes even in quiet hours and with its kind turned off, since the user is waiting for it (`asked`).

**Who sent an alert.** Knowing a user's Forwarding Address is enough to write to it, and both the sender and the text of an email are easy to make up. So `app/services/email_origin.py` goes by what can't be: the signature (DKIM) a mail service puts on what it sends. Cloudflare checks it as the email arrives, and the email worker passes the result on. An email counts only when:

- **the bank signed it** (its domain is in a parser's `sender_domains`, or under one that is). A Gmail filter forwards an alert with its signature whole.
- **the user forwarded it by hand**, from the address they sign in with, signed by that address's mail service. That replaces the bank's signature with their own, so the bank is worked out from the text.

Anything else is answered with a 200 and `not_genuine`, and dropped before it's read. When the sender claims to be a bank MoniMata knows, Sentry gets the bank's name and nothing else: it may be a forgery, or a bank that signs its alerts in another name, which then belongs in its `sender_domains`. Gmail's forwarding confirmations pass the same check, against Google.

### The bank parser protocol

`app/services/ingestion/base.py` defines three protocols:

```
EmailBankParser       — parse(body: str) -> ParsedTransaction | None
StatementBankParser   — identify(content, email_body, password) -> (account_number, bank_slug) | None
                        parse(content, filename, password) -> ParsedStatement
ReceiptBankParser     — read(receipt: ReceiptFile) -> ParsedReceipt | None
```

A `ParsedReceipt` has both sides of the payment. The receipt may be from either side's bank, so `app/services/receipts.py` looks for both among the plan's accounts, whatever their bank, and then for a transaction that's already there. A bank that never prints the sender's number marks them `unnumbered`: the sender is then the user's one account at that bank, unless the money came to the user from someone with another name.

An email that has only HTML is turned into text first (`app/services/email_text.py`), a table cell to a line. An alert that gives the day but no time sets `day_only`: it's recorded at the moment it arrives, or on its own day when it was forwarded later.

A locked statement is opened with the password its bank makes from the account number (`register_statement_password_fn`). When the statement prints only part of the number, the password that opened it says whose it is.

Each bank in `app/services/ingestion/banks/` implements whichever protocols are appropriate for that institution. The registry (`registry.py`) imports every bank package and builds lookup tables at startup. Channel dispatchers call `iter_email_parsers()`, `identify_statement()`, etc. — they never import bank packages directly.

### The narration cleaning pipeline

Raw bank narration strings are noisy — they contain reference tokens, account numbers, USSD routing strings, and date fragments that vary per transaction. Matching on raw narration would cause near-zero cache hit rates.

`clean_narration()` in `app/services/categorization/__init__.py` applies a deterministic multi-step regex pipeline:

1. Strip leading channel indicators (`TRF FROM`, `NIP TRSF FRM`, `POS PURCHASE AT`, etc.)
2. Remove reference codes (`REF:`, `SESN:`, `TRAN:`, `RRN:`, `FT…`)
3. Strip trailing routing strings (`VIA USSD`, `VIA INTERNET BANKING`, `ON DD/MM/YYYY`)
4. Remove inline account/phone number fragments (`TO 0023423423`, `FROM 0803…`)
5. Remove standalone long numbers (7+ digits)
6. Remove date-like patterns
7. Lower-case and collapse whitespace

Example:

```
Input:   "TRF FROM 0023423423 TO CHINEDU ENTERPRISES VIA USSD REF:71625372/IKEJA"
Output:  "chinedu enterprises"
```

The cleaned narration is stored once at insert time as `Transaction.cleaned_narration` and reused for all downstream lookups — no reprocessing needed on subsequent categorisation attempts.

### Deduplication

A bank's own reference (`external_ref`) is unique per account, so the same alert twice adds one transaction. Statement rows also carry `statement_ref`: the bank's reference, or one made from the row when the bank prints none.

`app/services/statements.py` matches each statement row:

1. **By reference**, when both sides have the bank's.
2. **By amount and direction within a day**, when either side has none, or the bank's statements print another kind of reference than its alerts (`made_refs`). One transaction it can be is a match. As many rows as transactions pair up, nearest day and most alike description first.
3. **Any of several:** the row is added with `possible_duplicate_of` set, for Review to ask about.

A match takes the statement's amount, date, direction and balance and is locked; its category, memo, splits, transfer link and first description stay. An alert that arrives after a statement already listed its transaction is dropped. Nothing is remembered about deleted transactions, so a later statement can bring one back.

### What counts

A transaction counts in the plan from the moment its account started (`starts_at`), whatever its source. Earlier ones are history: kept for reports and predictions, never counted and never in Review. A statement never moves the start or the starting balance. See [ADR 0008](../../docs/adr/0008-start-date-decides-what-counts.md).

Reconciling records what was missing as one adjustment. When a statement brings in the transactions themselves, that adjustment shrinks by as much, or goes.

---

## 6. Categorisation Pipeline

Money out goes through tiers, surest first, and stops at the first that gives a category:

```
1. The user's own rule for the merchant   → exact_match (settled), or last_choice when their choices differ
2. A bank's charge, by its words          → bank_charge (settled)
3. The merchant list, by Category Kind    → global_merchant
4. Keywords, by Category Kind             → keyword
5. Vector similarity (all-MiniLM-L6-v2)   → vector
6. Heuristic scoring (rapidfuzz + rules)  → heuristic
7. The user's own AI key, in a later task → llm
```

What isn't settled is a **Prediction**: it counts at once and waits in Review ([ADR 0007](../../docs/adr/0007-predictions-count-before-confirmation.md)). Money in is income unless it looks like a refund, which Review asks about.

- **The merchant** is read from the description (`merchant_key()`) and kept on the transaction. Rules and Review's groups go by it. Similar spelling never joins two.
- **Kinds, not names:** the merchant list and the keywords say `eating_out`, and the plan's category of that kind gets it, whatever the user calls it. When a plan has none, Review offers to add it.
- **Rules are worked out** from the choices that stand, never written by hand, so correcting or undoing one corrects the rule.
- **After changing the merchant list**, or how a description is read, `python -m scripts.refresh_merchants` reads every transaction again. The container runs it on start, and it does nothing when neither changed.

**Review** (`app/services/review.py`, routes under `/plans/{plan_id}/review`) arranges what waits into groups of one merchant and cards that ask one thing each. Every answer returns an `undo_id`. History that has no category is arranged the same way under `/review/history`, for reports, and takes the same answers: one about history teaches the merchant's rule and changes nothing in the plan. When statements bring both halves of an old transfer and only one pairing is possible, `pair_history()` links them by itself.

[`docs/CATEGORISATION.md`](../../docs/CATEGORISATION.md) has the whole system: confidences, scoring rules, what the AI provider is sent, and how to extend it.

---

## 7. Zero-Based Budget Engine

MoniMata implements a strict **YNAB-style Zero-Based Budget**: every Kobo that enters the system must be explicitly assigned to a category before it can be considered "planned." Money not assigned sits in **Ready to Assign** (called `tbb` in the API).

### Core concepts

| Term             | Meaning                                                                                   |
| ---------------- | ----------------------------------------------------------------------------------------- |
| **Ready to Assign** | Money received that has not been assigned to any category                            |
| **Assigned**     | How much the user has explicitly earmarked for a category this month                      |
| **Activity**     | Net transaction flow in the category this month (negative = spending, positive = refunds) |
| **Available**    | `carried_over + assigned + activity` — the live spendable balance                         |
| **Carried Over** | The closing Available from the prior month (clamped to zero if negative)                  |

### Figures are calculated, not stored

`app/services/budget_engine.py` is the only place budget figures are worked out (ADR 0002). Only **Assigned** is stored: `budget_months` holds one row per `(plan_id, category_id, month)`, with `month` the 1st of the month. Everything else is calculated from those rows and from transactions each time it is read, so a back-dated transaction, a recategorisation or an edit to an old assignment shows up in every later month at once, with nothing to keep in step.

`Ledger.load(db, plan_id)` runs three grouped queries (assignments, Activity per category and month, money entering Ready to Assign per month) and answers any category and month from them:

- **Activity** (category, month): the category's transactions in the month plus split lines naming it (split amounts are positive; the parent's type gives the sign). Statement imports are excluded: they are history, already reflected in the starting balance.
- **Available** (category, month): `carried_over + assigned + activity`, where `carried_over = max(0, previous month's Available)`. A month with no data passes its carry through unchanged.
- **Ready to Assign** (month M):

$$\text{RTA}(M) = \text{Received} - \sum \text{Assigned (every month)} - \sum_{m < M} \text{Overspent}(m)$$

  - **Received** is every uncategorised, unsplit transaction that counts (income, starting balances, reconciliation adjustments) dated up to the end of M or of the current month, whichever is later.
  - Assignments in future months count now, as in YNAB.
  - **Overspent** is the cash overspending of a month: the sum of the negative Available figures. It does not carry into the category; it comes out of Ready to Assign the following month.
  - A negative Ready to Assign carries forward: it means more was assigned than the user has.

Months are calendar months in Lagos time (see below). `tests/test_budget_engine.py` pins each rule down.

### Inflow classification — Type A vs Type B

Not every credit should feed TBB:

| Type                    | Examples                            | `category_id` | Effect                                    |
| ----------------------- | ----------------------------------- | ------------- | ----------------------------------------- |
| **A — Absolute Income** | Salary, dividends, starting balance | `NULL`        | Increases TBB                             |
| **B — Reimbursements**  | Refunds, shared bill repayments     | Non-null      | Increases that category's `activity` only |

When a user manually enters or adjusts a credit, they choose which type it is. Automated ingestion defaults to Type A (null category) and lets the categorisation pipeline re-route it to Type B if it recognises the narration as a refund.

### Category targets

`required_this_month()` in `budget_logic.py` calculates how much still needs to be assigned to meet a `CategoryTarget`. Three behaviour models are supported:

| Behaviour   | Formula                                        | Use case                                                          |
| ----------- | ---------------------------------------------- | ----------------------------------------------------------------- |
| `set_aside` | `max(0, amount − assigned_t)`                  | Bills — must be funded fresh each month regardless of rollover    |
| `refill`    | `max(0, amount − carried_over_t − assigned_t)` | Groceries — existing rollover counts toward the goal              |
| `balance`   | `max(0, amount − available_t)`                 | Emergency fund — maintain the live balance at or above the target |

For **weekly** targets, the engine counts the exact number of occurrences of `target.day_of_week` in the active calendar month using `calendar.monthrange` — never an estimate. A weekly-Friday ₦5,000 target in a 5-Friday month costs ₦25,000.

For **yearly / custom** sinking funds, the shortfall is spread evenly over the months remaining until `target_date` using `ceil(needed / months_left)`.

### Account reconciliation

`POST /plans/{plan_id}/accounts/{id}/reconcile` accepts a `true_actual_balance` (the user's verified real-world balance in milliunits). The endpoint:

1. Computes the tracked balance: the sum of the account's transactions that count, its starting balance among them (`app/services/balances.py`).
2. Calculates `delta = true_actual_balance − tracked_balance`.
3. If `delta != 0`, inserts a `MONIMATA_RECONCILIATION` transaction with `category_id = None` and `source = system`.
4. Returns the delta and the new balance.

Because the reconciliation transaction has no `category_id`, the delta flows directly into Ready to Assign: a positive delta adds to it, a negative delta takes from it.

---

## 8. Background Workers

All async work runs in **Celery** workers. The Celery app (`worker/celery_app.py`) connects to Redis as its broker and result backend.

### Task inventory

| Task                               | Trigger                               | What it does                                                                                                               |
| ---------------------------------- | ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `categorize_transactions`          | After any new transaction is inserted | Runs the five-tier categorisation pipeline; writes `UserCategoryRule` on success                                           |
| `process_bank_statement`           | `POST /uploads/statement`             | Reads the PDF into its account (`app/services/statements.py`), then sends one Update saying what came in or that it couldn't be read |
| `read_shared_file`                 | `POST /shared-files`                  | Brings in a file shared from another app (`app/services/shared_files.py`), or sends an Update saying why not                         |
| `evaluate_nudges`                  | After categorisation completes        | Evaluates threshold / large-tx / pay-received triggers; creates `Nudge` rows                                               |
| `withdraw_pushes`                  | Enqueued when a member acts on a transaction | Takes its pushes off every member's phones, and drops those still waiting for quiet hours to end |
| `deliver_queued_nudges`            | Beat — 7:05 AM WAT daily              | Sends push notifications for nudges held during quiet hours                                                                |
| `weekly_review_nudges`             | Beat — Friday 5:00 PM WAT             | Sends weekly spending summary nudges                                                                                       |
| `embed_category_rule`              | After a UserCategoryRule is created   | Generates and stores a vector embedding for Tier 2c                                                                        |
| `nudge_to_review`                  | Beat — every 15 minutes               | Sends the evening nudge to review to those for whom it's 19:00 (`app/services/review_nudge.py`)                            |
| `settle_streaks`                   | Beat — every 15 minutes               | Settles the day that ended for each running Streak: quiet, free or missed (`app/services/streak.py`)                       |
| `generate_recurring_transactions`  | Beat — 00:05 WAT daily                | Adds what repeats have due, each a copy of the latest (`app/services/recurring.py`)                                        |
| `tell_lapsed_plans`                | Beat — hourly, at 20 past             | Tells everyone else in a plan that its owner's subscription has ended, once each time it does (`app/services/together.py`) |

### Beat schedule

| Schedule                 | Task                    |
| ------------------------ | ----------------------- |
| Daily 7:05 AM WAT        | `deliver_queued_nudges` |
| Every Friday 5:00 PM WAT | `weekly_review_nudges`  |
| Daily 00:05 WAT          | `generate_recurring_transactions` |
| Every 15 minutes         | `nudge_to_review`, `settle_streaks` |
| Hourly, at 20 past       | `tell_lapsed_plans` |

---

## 9. Real-Time Events

`GET /ws/events` upgrades to a WebSocket connection. The client's first message signs it in, `{"type": "auth", "token": "<access token>"}`, and the server answers `{"type": "ready"}`; the token stays out of the address, which servers log. It closes with 4001 when the token isn't valid and 4002 without a subscription. The server then pushes JSON events whenever data changes for the connected user. The mobile client uses these events to invalidate its TanStack Query caches without polling.

Event payload (`plan_id` is present when the change is to a plan's data):

```json
{
  "type": "invalidate",
  "keys": ["transactions", "budget", "accounts"],
  "plan_id": "…"
}
```

`ws_manager.py` has two senders, both going through Redis pub/sub so any API process or worker can call them:

- `notify_plan(db, plan_id, keys)`: a plan's data changed; every member of the plan is told, so a shared plan stays current on each member's phone.
- `notify_user(user_id, keys)`: the user's own data changed (nudges, settings).

---

## 10. Nudge Engine

`app/services/nudge_engine.py` evaluates four trigger types after every categorised transaction:

| Trigger           | Condition                                                      |
| ----------------- | -------------------------------------------------------------- |
| `threshold_80`    | Spending has consumed 80–99% of the category's assigned budget |
| `threshold_100`   | Spending has reached or exceeded 100% of assigned              |
| `large_single_tx` | A single debit consumed ≥ 40% of the category's budget         |
| `pay_received`    | A credit of ≥ ₦50,000 arrived (`category_id = NULL`)           |

**Deduplication:** Only one nudge per `(user, trigger_type, category_id, WAT calendar day)` is created. `threshold_100` supersedes `threshold_80` for the same category on the same day.

**Quiet hours:** Derived from `user.nudge_settings.quiet_hours_start/end` (stored as `HH:MM` WAT). During quiet hours, `nudge.delivered_at` is left `NULL` and the nudge is held for the 7:05 AM batch delivery.

**Fatigue limit:** `user.nudge_settings.fatigue_limit` (default 5) caps total nudges per calendar day on the user's clock. One nudge per category per day is enforced independently.

Message templates use Pidgin English and are written in `nudge_engine.py`. Example: `"⚠️ {category_name} don reach 80%"`.

---

## 11. Adding a Bank

1. Create a directory under `app/services/ingestion/banks/<bank_slug>/`.
2. Create an `__init__.py` that imports and registers your parsers.
3. Implement whichever protocols apply (`EmailBankParser`, `StatementBankParser`, `ReceiptBankParser`) from `app/services/ingestion/base.py`.
4. Register the bank in `app/services/ingestion/registry.py` by adding it to the appropriate parser iterator.
5. Add its `logo.svg` to the directory: a circle that fills a square canvas, since the app draws it as it is. The API serves it, and phones keep it until it changes.

No changes are needed to routers, channels, or worker tasks — the registry lookup handles dispatch automatically.

### Parser contract

`parse()` / `identify()` must be **pure functions** — no database access, no HTTP calls, no side effects. They receive raw bytes or a string and return a `ParsedTransaction` (or `None` on failure). All I/O happens in the channel dispatcher or Celery task.

Narration returned from `parse()` should be the raw bank narration string. `clean_narration()` is called automatically at the upsert layer — do not pre-clean inside the parser.

---

## 12. Database Migrations

Migrations live in `alembic/versions/`. The API shares its database with the auth hub, which owns `users` and keeps its own migration history (version table `alembic_version_admin`); `alembic/env.py` leaves `users` out of this one.

```bash
# Apply all pending migrations
alembic upgrade head

# Create a new migration (auto-generate from model diff)
alembic revision --autogenerate -m "short description"

# Check that the migrations match the models
alembic check

# Check current state
alembic current

# Roll back one step
alembic downgrade -1
```

CI applies every migration to an empty database, checks the result against the models, rolls all the way back and applies them again.

### Convention

- Migration filenames: `<revision>_short_snake_case_description.py`, with the description also as the docstring's first line.
- `downgrade()` undoes everything `upgrade()` creates, enum types included (`sa.Enum(name=...).drop(...)`), so CI's round trip passes.
- Always include a `downgrade()` function, even if it's a no-op with a comment explaining why rollback is destructive.
- Enum additions (`ALTER TYPE … ADD VALUE`) in PostgreSQL cannot be rolled back within a transaction — add a comment to `downgrade()` noting this.

---

## 13. Code Quality

### Type checking

```bash
# From apps/api with .venv activated
mypy app
```

All 87 source files must report 0 errors before merging. mypy is configured in `pyproject.toml`.

### Linting and formatting

```bash
# Install git hooks (one-time after cloning)
uv run pre-commit install

# Run manually
uv run pre-commit run --all-files
```

Two steps run on every commit:

| Step               | What it enforces                                                |
| ------------------ | --------------------------------------------------------------- |
| `ruff check --fix` | PEP 8, unused imports, upgrade patterns (E, F, I, UP rule sets) |
| `ruff format`      | Black-compatible formatting                                     |

### Logs hold no transactions

No log or error report lets the team read users' transactions. `tests/test_logging.py` checks the parts below that apply everywhere.

- Tracebacks show no local variables, in the console, the log files and Sentry (`app/core/logging_config.py`, `app/core/sentry.py`). Sentry gets no request bodies either.
- Database errors don't quote the values or the row (`make_engine()` in `app/core/database.py`).
- A log line names a transaction by its id. Never log an amount, a description, a balance, an alert's subject or text, or the message of an error raised while reading one.

### Money safety rules

- **Never use `float` for money.** All amounts are `int` milliunits (ADR 0006).
- **Never store `available`.** Always derive it from `carried_over + assigned + activity`.
- **Never sum all credits for TBB.** Only `category_id IS NULL` transactions feed TBB.
- **Timestamps are stored in UTC; days and months are Lagos days and months.** A transaction at 00:30 on 1 June in Lagos belongs to June. Work out "today", "this month", a month's or day's bounds and the month a transaction falls in with `app/core/clock.py` (in SQL: `clock.local()` / `clock.sql_month()`), never with `date.today()` or UTC dates.
