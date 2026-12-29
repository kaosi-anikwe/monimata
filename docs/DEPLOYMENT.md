# Deploying the API

The API runs on [Coolify](https://coolify.io). This guide sets it up from nothing, with its database, and says how to update it. Coolify changes its menus, so names may differ a little.

## What runs

| What | From | Address |
| --- | --- | --- |
| Postgres 16 with pgvector | the image `pgvector/pgvector:pg16` | private |
| Redis 7 | Coolify's Redis | private |
| API, worker and beat | this repository, `apps/api/docker-compose.prod.yml` | `api.monimata.ng` |
| Email worker | `apps/email-parser`, on Cloudflare. GitHub Actions deploys it from `main` | none |

The API needs the auth hub, which signs people in and makes the `users` table. The two share one database and one Redis. The hub is a private repository with its own guide (`docs/DEPLOYMENT.md` there). The order is: Postgres and Redis, then **the hub, then the API**.

The worker's image holds PyTorch (the CPU build) and the embedding model, about 3.5 GB unpacked. Leave the server at least 15 GB of free disk and 4 GB of memory for the first build.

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
openssl rand -hex 32     # AES_ENCRYPTION_KEY
openssl rand -hex 32     # BANK_ALERT_WEBHOOK_SECRET
python3 -c "import base64, secrets; print(base64.urlsafe_b64encode(secrets.token_bytes(32)).decode())"  # FERNET_KEY
```

`JWT_PUBLIC_KEY` comes from the hub: its guide makes the pair of keys. The private one never comes here.

## 3. The auth hub

Deploy it now, by its own guide. Its `/health` has to answer `ok` before going on.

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
| `RESEND_API_KEY` | the API's own, which can only send (step 1 of the hub's guide). Without it nobody gets Gmail's link to finish setting up forwarding |
| `UMAMI_WEBSITE_ID` | counts how far people get in onboarding. In Umami, add a website named MoniMata app, with the domain `app`, and copy its ID. Not monimata.ng's ID, or the app's counts mix with the website's. Without it nothing is counted |
| `SENTRY_DSN` | optional |

Deploy it. The first build takes a while. The API runs the migrations, then the worker and beat start once it's healthy.

If an older API, worker or beat is still deployed on the same database or Redis, **delete it**. Two beats do everything scheduled twice.

## 5. After the first deployment

1. **Finish the hub's guide.** Its last steps need the API's tables: the nudge rules, RevenueCat and an admin.
2. **Email worker:** in Cloudflare, `WEBHOOK_SECRET` has to equal `BANK_ALERT_WEBHOOK_SECRET`. If `API_BASE_URL` is set, it has to be `https://api.monimata.ng`.
3. **Backups:** turn on scheduled backups for Postgres, to storage outside this server, and try restoring one.

## 6. Check it

```bash
curl https://api.monimata.ng/health
```

- The worker's log says `ready`, and beat's says `beat: Starting`.
- With a build of the app that uses these addresses: sign up, get the code by email, start a trial, and see the Plan.
- Forward a bank alert, and see it in Review.
- `/docs` isn't there: `ENV=production` turns it off.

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
