# Deploying MoniMata

MoniMata's servers run on [Coolify](https://coolify.io). This guide sets them up from nothing, and says how to update them. Coolify changes its menus, so names may differ a little.

## What runs

| What | From | Address |
| --- | --- | --- |
| Postgres 16 with pgvector | the image `pgvector/pgvector:pg16` | private |
| Redis 7 | Coolify's Redis | private |
| Auth hub | the `monimata-admin` repository, `backend/` | `auth.monimata.ng` |
| API, worker and beat | this repository, `apps/api/docker-compose.prod.yml` | `api.monimata.ng` |
| Admin console | `monimata-admin`, `frontend/` | `console.monimata.ng` |
| Email worker | `apps/email-parser`, on Cloudflare. GitHub Actions deploys it from `main` | none |

The hub and the API share one database and one Redis. The hub makes the `users` table, and the API's tables refer to it, so **the hub is deployed first**.

The worker's image holds PyTorch and the embedding model, several GB. Leave the server at least 15 GB of free disk and 4 GB of memory for the first build.

## 1. Postgres and Redis

Skip what already exists.

1. In a Coolify project, add a **PostgreSQL** database and set its image to `pgvector/pgvector:pg16`. Don't make it public.
2. Add a **Redis** database. Set its custom configuration to `appendonly yes`: sign-ins live only in Redis, and without this a crash signs people out. On a Redis that already holds data, follow "Redis keeps sign-ins" in the hub's `DOCKER.md` first.
3. In the database's terminal, as the `postgres` superuser, make an empty database with the extension the API needs:

   ```sql
   CREATE DATABASE monimata;
   \c monimata
   CREATE EXTENSION IF NOT EXISTS vector;
   ```

   If the apps sign in as another user, make that user the database's owner.

To start over with an empty database, stop the hub, the API, the worker and beat first. **Back it up if anything in it matters: this can't be undone.**

```sql
DROP DATABASE monimata WITH (FORCE);
```

Then create it again as above. Everyone's sign-in stops working, since their accounts are gone.

Copy the **internal** URLs of both. They're `DATABASE_URL` and `REDIS_URL` below, the same for the hub and the API. `DATABASE_URL` has to start with `postgresql://`: change it if Coolify's starts with `postgres://`, and check that it ends with the database's name.

## 2. Keys

Make these once, and keep them in a password manager. Losing an encryption key loses what it encrypts.

```bash
# The hub's private key, and the public one that the API checks with
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out private.pem
openssl rsa -in private.pem -pubout -out public.pem
base64 -w0 private.pem   # JWT_PRIVATE_KEY, on the hub only
base64 -w0 public.pem    # JWT_PUBLIC_KEY, on both

openssl rand -hex 32     # AES_ENCRYPTION_KEY: run it twice, one for each
openssl rand -hex 32     # BANK_ALERT_WEBHOOK_SECRET
openssl rand -hex 32     # REVENUECAT_WEBHOOK_AUTH
python3 -c "import base64, secrets; print(base64.urlsafe_b64encode(secrets.token_bytes(32)).decode())"  # FERNET_KEY
```

Delete the two `.pem` files afterwards.

## 3. The auth hub

Add an **Application** from the `monimata-admin` repository, branch `main`:

| Setting | Value |
| --- | --- |
| Build pack | Dockerfile |
| Base directory | `/backend` |
| Port | `8001` |
| Domain | `https://auth.monimata.ng` |
| Health check | off: Coolify's needs `curl`, which the image doesn't have |

Its variables:

| Variable | Value |
| --- | --- |
| `ENV` | `production` |
| `DATABASE_URL`, `REDIS_URL` | from step 1 |
| `JWT_PRIVATE_KEY`, `JWT_PUBLIC_KEY` | from step 2 |
| `AES_ENCRYPTION_KEY` | from step 2 |
| `API_URL` | `https://api.monimata.ng` |
| `SITE_URL` | `https://monimata.ng` |
| `CORS_ORIGINS` | `["https://console.monimata.ng"]` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM`, `SMTP_USE_TLS` | the mail account. **Without it nobody can sign up**: the code can't be sent. Port 587 goes with `true`, 465 with `false` |
| `GOOGLE_CLIENT_IDS` | the web and iOS client IDs, as `["…","…"]` (`apps/mobile/src/lib/config.ts`) |
| `APPLE_CLIENT_IDS` | `["ng.monimata","ng.monimata.signin"]` |
| `REVENUECAT_SECRET_KEY` | RevenueCat's secret key (v1). Without it nobody gets access |
| `REVENUECAT_WEBHOOK_AUTH` | from step 2 |
| `FORWARDED_ALLOW_IPS` | `*`. Limits on sign-ups and sign-ins count by address. Without this, everyone seems to come from Coolify's proxy and shares one limit |
| `SENTRY_DSN` | optional |

`FORWARDED_ALLOW_IPS=*` is safe only because nothing but the proxy can reach the container: don't publish its port on the server.

Deploy it. It runs its own migrations, then `https://auth.monimata.ng/health` answers `ok`.

## 4. The API, worker and beat

Add another **Application**, from this repository, branch `main`:

| Setting | Value |
| --- | --- |
| Build pack | Docker Compose |
| Base directory | `/apps/api` |
| Compose file | `/docker-compose.prod.yml` |
| Domain, for the service `api` | `https://api.monimata.ng:8000`. The port says where the container listens; the address people use has none |
| Connect to predefined network | on, when Postgres and Redis run in Coolify too |

Coolify lists the file's variables. These are required:

| Variable | Value |
| --- | --- |
| `DATABASE_URL`, `REDIS_URL` | the same as the hub's |
| `JWT_PUBLIC_KEY` | the same as the hub's |
| `AES_ENCRYPTION_KEY`, `FERNET_KEY`, `BANK_ALERT_WEBHOOK_SECRET` | from step 2 |

And these are needed for everything to work:

| Variable | Value |
| --- | --- |
| `MIN_APP_VERSION` | `0.9.0`: older apps can't work with this API |
| `SANITY_PROJECT_ID`, `SANITY_API_TOKEN` | Help's articles. The token only if the dataset is private |
| `SMTP_…` | the same as the hub's |
| `SENTRY_DSN` | optional |

Deploy it. The first build takes a while. The API runs the migrations, then the worker and beat start once it's healthy.

If an older API, worker or beat is still deployed on the same database or Redis, **delete it**. Two beats do everything scheduled twice.

## 5. After the first deployment

1. **Nudge rules:** in the hub's terminal, run `python -m scripts.seed_nudge_rules`. A new database has none.
2. **RevenueCat → Integrations → Webhooks:** the address `https://auth.monimata.ng/webhooks/revenuecat`, with `REVENUECAT_WEBHOOK_AUTH`'s value as the Authorization header. Send both production and sandbox events, or testers' purchases don't arrive.
3. **Email worker:** in Cloudflare, `WEBHOOK_SECRET` has to equal `BANK_ALERT_WEBHOOK_SECRET`. If `API_BASE_URL` is set, it has to be `https://api.monimata.ng`.
4. **Website:** in Cloudflare Pages, set `PUBLIC_HUB_URL` to `https://auth.monimata.ng` and deploy again. The delete-account page calls it, and Google Play checks that page.
5. **Admin console:** build it again with `VITE_API_URL=https://auth.monimata.ng`. The address is fixed when it's built.
6. **An admin:** sign up in the app, then in the database: `UPDATE users SET role = 'admin' WHERE email = '…';`
7. **Backups:** turn on scheduled backups for Postgres, to storage outside this server, and try restoring one.

## 6. Check it

```bash
curl https://auth.monimata.ng/health
curl https://api.monimata.ng/health
```

- The worker's log says `ready`, and beat's says `beat: Starting`.
- With a build of the app that uses these addresses: sign up, get the code by email, start a trial, and see the Plan.
- Forward a bank alert, and see it in Review.
- `/docs` isn't there: `ENV=production` turns it off, on both.

## Updating

Deploy `main` in Coolify, or turn on automatic deployment. Migrations run by themselves.

- **Before a release of the app**, deploy the API it needs.
- **When the hub and the API both change**, read the new migrations' notes. Some say which goes first.
- **Back up the database first** when a migration deletes or rewrites anything.
- **To go back,** redeploy the previous version in Coolify. Its code may not work with a newer database, so restore the backup if the migration can't simply stay.

## Pre-launch Checklist: Users' Data in Postgres

Before the first real user, and again whenever `DATABASE_URL` points to another server. The API keeps users' transactions out of its own logs (`apps/api/README.md`, "Logs hold no transactions"), but Postgres keeps a log too. When a statement fails, it writes down the statement with its values and the row that failed, and only its own settings can stop that.

- [ ] The deployed API and auth hub are recent enough to have tracebacks without local variables
- [ ] Failing statements are logged without their values: `log_min_error_statement` is `panic` and `log_error_verbosity` is `terse`. The error and the constraint's name are still logged
- [ ] Statements that succeed aren't logged: `log_statement` is `none` and `log_min_duration_statement` is `-1`. The API's queries reach Postgres with the values already in them
- [ ] On a managed Postgres, its query insights are off or show queries without their values
- [ ] On a remote Postgres, `DATABASE_URL` requires TLS and checks the server, for both the API and the auth hub

**On a Postgres you run yourself,** a superuser can set the first two for MoniMata's database alone, so other services on the same server keep their logging:

```sql
ALTER DATABASE monimata SET log_min_error_statement = 'panic';
ALTER DATABASE monimata SET log_error_verbosity = 'terse';
```

They apply to new connections, so restart the API, the workers, beat and the auth hub.

**On a managed Postgres** you usually aren't a full superuser, so these are set in the provider's console. Check that the provider allows it before choosing one.

**TLS:** without `sslmode`, a connection can fall back to an unencrypted one. `verify-full` refuses that, and refuses a server whose certificate doesn't match. `sslrootcert` is the provider's CA file, at its path inside the container if the app runs in one:

```bash
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/monimata?sslmode=verify-full&sslrootcert=/path/to/provider-ca.crt
```

**To check,** connect with the app's own `DATABASE_URL`, since the settings can differ by database:

```sql
SHOW log_min_error_statement;     -- panic
SHOW log_error_verbosity;         -- terse
SHOW log_statement;               -- none
SHOW log_min_duration_statement;  -- -1
SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid();  -- t on a remote server
```
