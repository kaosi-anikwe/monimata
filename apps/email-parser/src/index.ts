// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { withSentry } from '@sentry/cloudflare';

import { readEmail } from './read';

export interface Env {
    /** Shared secret validated by FastAPI /webhooks/bank-alerts */
    WEBHOOK_SECRET: string;
    /** Sentry DSN for error reporting */
    SENTRY_DSN: string;
    /** API base URL (default: https://api.monimata.ng) */
    API_BASE_URL?: string;
}

/** Hand the email to the API. An error leaves out who it was from and to. */
async function forward(message: ForwardableEmailMessage, env: Env): Promise<void> {
    const apiUrl = `${env.API_BASE_URL ?? 'https://api.monimata.ng'}/webhooks/bank-alerts`;
    const rawEmail = await new Response(message.raw).arrayBuffer();

    const response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'X-MoniMata-Secret': env.WEBHOOK_SECRET,
        },
        body: JSON.stringify(await readEmail(rawEmail, message.to)),
    });

    if (!response.ok) {
        throw new Error(`API responded ${response.status}: ${await response.text()}`);
    }
}

// Sentry names what it reports after the address an email was for, which is a
// user's. So it's given this, and never sees the email.
const STAND_IN = { to: 'a user' } as ForwardableEmailMessage;

export default {
    async email(message, env, ctx) {
        const reported = withSentry(
            (sentryEnv: Env) => ({
                dsn: sentryEnv.SENTRY_DSN,
                sendDefaultPii: false,
                tracesSampleRate: 0,
            }),
            { email: () => forward(message, env) } satisfies ExportedHandler<Env>,
        );
        await reported.email!(STAND_IN, env, ctx);
    },
} satisfies ExportedHandler<Env>;
