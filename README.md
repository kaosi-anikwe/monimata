# MoniMata

**A budgeting app for Nigerians.** MoniMata reads the alerts your bank emails you, so your spending adds itself. You give every naira a job before you spend it, and always know what's left.

It's coming to Android and iPhone: [monimata.ng](https://monimata.ng).

## What's open

**We have nothing to hide. The app on your phone and the API behind it are public, so anyone can read how MoniMata handles your alerts.**

| Part                                                  | Where               |
| ----------------------------------------------------- | ------------------- |
| The Android and iPhone app                            | `apps/mobile`       |
| The API: reading alerts, categories, budgets, reports | `apps/api`          |
| The worker that receives forwarded alerts             | `apps/email-parser` |
| Sign-in, accounts and our admin console               | Private             |

The API only accepts sign-ins from that private service, so this repository can't run as a complete MoniMata by itself.

- **[Contributing](CONTRIBUTING.md):** how to help, and what must never be in an issue or a pull request
- **[Security](SECURITY.md):** how to tell us about a problem privately
- **[Name and logo](TRADEMARKS.md):** use the code, but not our name

## What it does

- **Adds transactions from bank alerts.** You set your email to forward the alerts to your own MoniMata address. It never asks for your bank login, and it can't move money.
- **Reads receipts and statements** you upload or share from another app. You can also type a transaction in, even offline.
- **Suggests a category** for each one. You say yes or change it in Review, and it learns from your answers.
- **Plans your month:** assign what you have, set targets, and see which categories still need money.
- **Shows where the money went:** spending, income, net worth and what repeats.
- **Shares a plan** with up to three other people, with MoniMata Together.
- **Tells you when something needs you,** in English or Pidgin.

## How it fits together

```text
Bank alert, forwarded from your email      The app (Android, iPhone)
                 │                                     ▲
                 ▼                                     │
     Email worker (Cloudflare)                         │
                 │                                     │
                 ▼                                     ▼
┌─────────────────────────────────────────────────────────────┐
│                        API (FastAPI)                        │
└─────────────────────────────────────────────────────────────┘
                 │                                     │
                 ▼                                     ▼
        PostgreSQL, Redis  ◄───────────────►  Workers (Celery)
                                        statements, categories,
                                                repeats, nudges
```

- **The API works out every figure.** The app shows them, and keeps an encrypted copy of what it last loaded so you can still read it offline. The only change you can make offline is adding a transaction.
- **Each bank has its own reader** for alerts, statements and receipts, in `apps/api/app/services/ingestion/banks`.
- **Money is stored in whole thousandths** of the currency, never as decimals: ₦150.00 is `150000`.

The reasons behind these are in [docs/adr](docs/adr), and the words we use for things are in the [glossary](GLOSSARY.md).

| Part                | Built with                                                             |
| ------------------- | ---------------------------------------------------------------------- |
| `apps/mobile`       | React Native, Expo, native controls through `@expo/ui`, TanStack Query |
| `apps/api`          | Python, FastAPI, SQLAlchemy, Celery, PostgreSQL with pgvector, Redis   |
| `apps/email-parser` | TypeScript on Cloudflare Workers                                       |
| `libs/shared-types` | The API's types for the app, made from its OpenAPI description         |

## Running it

You need Node 22 and, for the API, Python 3.11, [uv](https://docs.astral.sh/uv/), PostgreSQL 16 with pgvector, and Redis 7. Each part's guide has the full steps:

- **[The API](apps/api/README.md#3-local-development)**
- **[The app](apps/mobile/README.md#running-locally),** in a development build, not Expo Go
- **[The email worker](apps/email-parser/README.md#setup)**

Without our sign-in service you can run the API, its tests and the app's tests, but not sign in to the app.

After changing the API's routes or schemas, run it locally and update the app's types with `npm run generate:types`.

### Checks

These run on every pull request that touches the part:

```bash
# in apps/api
uv run ruff check . && uv run ruff format --check . && uv run mypy app/
uv run pytest tests/

# in apps/mobile
npm run format:check && npm run lint && npm run typecheck && npm test
```

## More to read

| Guide                                              | What's in it                                                           |
| -------------------------------------------------- | ---------------------------------------------------------------------- |
| [Categories](docs/CATEGORISATION.md)               | How a transaction gets its category                                    |
| [Nudges](docs/NUDGE_DSL.md)                        | The rules behind nudges, and [how to test them](docs/NUDGE_TESTING.md) |
| [Subscriptions](apps/mobile/docs/subscriptions.md) | How the app sells and checks them                                      |
| [Deploying](docs/DEPLOYMENT.md)                    | The API and its workers, on Coolify                                    |
| [Releasing](docs/RELEASING.md)                     | New versions of the app and the API                                    |
| [Store listings](docs/STORE_LISTINGS.md)           | The app's page in each store, and their privacy forms                  |
| [Changelog](CHANGELOG.md)                          | What changed in each version                                           |

## License

This project is licensed under the **GNU Affero General Public License, version 3 or later (AGPL-3.0-or-later)**.  
See the [LICENSE](LICENSE) file for details.

The licence covers the code, not the MoniMata name, logo or app icons: see [TRADEMARKS.md](TRADEMARKS.md).

Copyright (C) 2026 Desktop Technologies Limited.

Every source file starts with both statements, so they stay with a file that's copied on its own:

```text
SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
SPDX-License-Identifier: AGPL-3.0-or-later
```

The commit hook adds them to new files, and CI checks them (`scripts/licence_headers.py`).
