# Testing nudges and updates

How to check MoniMata's Nudges and updates (`docs/NUDGE_DSL.md`) from the API's
tests to a push on a phone.

---

## 1. Automated tests

```bash
cd apps/api
DATABASE_URL=postgresql://monimata:monimata@localhost:5433/monimata \
REDIS_URL=redis://localhost:6380/0 .venv/bin/pytest tests/test_nudges.py \
  tests/test_nudge_engine.py tests/test_dsl_engine.py tests/test_nudge_rule_schema.py
```

- `test_nudges.py`: the routes: lists by kind and cursor, unread counts, mark
  all read, settings, push devices.
- `test_nudge_engine.py`: who gets a push and in which Android channel, quiet
  hours on the user's clock, voices, rule currencies, bank-alert updates.
- `test_dsl_engine.py`: the operators, context hydration and group limits.

The app's side (`apps/mobile`) has Jest tests for the Nudges page, the bell,
the settings screen and push routing (`npm test` there).

---

## 2. Rules in a local database

Rules are written in the auth hub's console (`monimata-admin`). A fresh local
database has none; seed the 100 starter rules from the hub's container. The
seed also rebuilds the Redis rule cache, which the API warms (empty) at startup:

```bash
podman exec monimata-admin_backend_1 python -m scripts.seed_nudge_rules
```

---

## 3. Making a nudge fire

A **manual transaction with a category** evaluates the rules at once, without a
Celery worker. Record a spend that crosses a rule's threshold, e.g. more than
80% of what's assigned to a category (`high_spend_pct_80`):

```bash
curl -X POST http://localhost:8000/plans/<PLAN_ID>/transactions/manual \
  -H "Authorization: Bearer <TOKEN>" -H "Content-Type: application/json" \
  -d '{"account_id": "<ACCOUNT_ID>", "category_id": "<CATEGORY_ID>",
       "amount": -45000000, "type": "debit", "narration": "Test spend",
       "date": "2026-12-21T12:00:00+01:00"}'
```

Amounts are milliunits (₦45,000 is `45000000`). Each rule group fires at most
`fatigue_limit` times a day per user (default 5); flush the counters with
`redis-cli --scan --pattern 'rl:nudge_gid:*' | xargs redis-cli del` to try again.

Bank alerts and imported statements are categorised by the Celery worker, which
then evaluates the rules. Start it with the local stack's `worker` profile:
`podman-compose --profile worker up -d worker beat` in `apps/api`.

---

## 4. Making a push

```bash
podman exec monimata-api_api_1 uv run python -m scripts.send_test_update <username> [transaction|statement|receipt_failed] [transaction id]
```

It goes through the same code as a real one, in the user's voice.
`transaction` pushes their latest transaction, or the one named, as it's filed
now. The others also add a row to the Updates tab.

---

## 5. Push on a phone

Pushes need a development build (`npx expo run:android`), not Expo Go, and a
signed-in user who allowed notifications. The app registers its phone with
`PUT /devices` at sign-in and on every start:

```sql
SELECT token, platform, time_zone, last_seen_at FROM push_devices WHERE user_id = '<USER_ID>';
```

Check:

- [ ] The app's own "Know when your money needs you" sheet appears on the first
      Plan visit after onboarding, then the system prompt.
- [ ] A nudge and an update both arrive as banners; on Android they sit in the
      "Nudges" and "Updates" notification channels.
- [ ] Tapping a push opens its destination (the Plan for `budget` and `target`,
      the Accounts tab for `accounts`) and marks it read; a push for another
      user (signed out offline) is ignored.
- [ ] With the app open, a new nudge lights the bell's dot without a refresh.
- [ ] Signing out removes the row from `push_devices`; signing in as someone
      else on the same phone moves it to them.

---

## 6. Quiet hours and switches

1. Set quiet hours that include now (on the phone's clock):

   ```bash
   curl -X PATCH http://localhost:8000/nudges/settings \
     -H "Authorization: Bearer <TOKEN>" -H "Content-Type: application/json" \
     -d '{"quiet_hours_start": "00:00", "quiet_hours_end": "23:59"}'
   ```

2. Make a nudge or update (§3, §4). It shows in the app at once, but
   `delivered_at` is null and no push arrives.
3. End the quiet hours, then run the delivery task by hand (it runs every ten
   minutes under beat):

   ```bash
   podman exec monimata-api_api_1 uv run celery -A app.worker.celery_app call app.worker.tasks.deliver_queued_nudges
   ```

With "Updates" switched off in the app's notification settings, updates are
still listed but not pushed; with "Nudges" off, no nudges are made at all.
