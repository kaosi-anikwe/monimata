# monimata-email-worker

Cloudflare Email Worker that receives forwarded bank-alert emails via [Cloudflare Email Routing](https://developers.cloudflare.com/email-routing/) and forwards the parsed payload to the MoniMata FastAPI backend at `/webhooks/bank-alerts`.

## How it works

```
Bank alert email
      ↓
Cloudflare Email Routing  (checks who signed the email, writes the result on top of it)
      ↓
this worker  (postal-mime reads the email; Sentry gets errors, without the email)
      ↓
POST https://api.monimata.ng/webhooks/bank-alerts
      { to, from, authentication, subject, body, html, attachments }
      Header: X-MoniMata-Secret: <WEBHOOK_SECRET>
      ↓
the API decides whether the email is genuine, then reads the alert
```

`authentication` is the topmost `Authentication-Results` header, the only one Cloudflare wrote: any further down came with the email, and could say anything. `from` is the address the email names as its sender, and is null when it names two. What the API makes of them is in its README, under "Who sent an alert".

## Setup

### 1. Install dependencies

```bash
cd apps/email-parser
npm install
```

### 2. Configure secrets

Production secrets are stored in the Cloudflare dashboard or set via Wrangler:

```bash
wrangler secret put WEBHOOK_SECRET
wrangler secret put SENTRY_DSN
```

For local development, copy `.dev.vars.example` to `.dev.vars` and fill in values:

```bash
cp .dev.vars.example .dev.vars
```

### 3. Deploy

```bash
npm run deploy
```

### 4. Configure Cloudflare Email Routing

In the Cloudflare dashboard → **Email Routing** for your domain:

1. Add a catch-all or specific rule to route bank alert emails to this worker.
2. Enable the worker as the email routing destination.

## Scripts

| Script               | Description                               |
| -------------------- | ----------------------------------------- |
| `npm run dev`        | Local dev server via `wrangler dev`       |
| `npm run deploy`     | Deploy to Cloudflare                      |
| `npm run tail`       | Stream live logs from the deployed worker |
| `npm test`           | Tests of what the API is handed           |
| `npm run type-check` | The tests, then TypeScript type checking  |

To try an email locally, run `npm run dev` and post a raw one to it. Cloudflare isn't there to check it, so write its result on top yourself:

```bash
curl -X POST "http://localhost:8787/cdn-cgi/local/email?from=ada@example.com&to=<username>@monimata.ng" --data-binary @alert.eml
```

## Environment variables

| Variable         | Description                                                      |
| ---------------- | ---------------------------------------------------------------- |
| `WEBHOOK_SECRET` | Shared secret; must match `BANK_ALERT_WEBHOOK_SECRET` on the API |
| `SENTRY_DSN`     | Sentry DSN for error monitoring                                  |
