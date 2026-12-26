// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { readEmail } from '../src/read.ts';

const CLOUDFLARE =
    'mx.cloudflare.net; dkim=pass header.d=bank.example header.s=s1 header.b=Ab1+/c==; dmarc=pass header.from=bank.example policy.dmarc=none; spf=none';

function read(headers: string[], body = 'You sent money') {
    const text = [...headers, 'Content-Type: text/plain; charset=utf-8', '', body, ''].join('\r\n');
    return readEmail(new TextEncoder().encode(text).buffer as ArrayBuffer, 'ada@monimata.ng');
}

test('passes on what the email says, and who Cloudflare says sent it', async () => {
    const email = await read([
        `Authentication-Results: ${CLOUDFLARE.replace('; dmarc', ';\r\n\tdmarc')}`,
        'Received: from mail.example',
        'From: "Bank, alerts" <No-Reply@bank.example>',
        'Subject: Transfer Successful',
    ]);
    assert.deepEqual(email, {
        to: 'ada@monimata.ng',
        from: 'No-Reply@bank.example',
        authentication: CLOUDFLARE,
        subject: 'Transfer Successful',
        body: 'You sent money\n',
        html: null,
        attachments: [],
    });
});

test('takes only the topmost result: the rest came with the email', async () => {
    const own = 'mx.cloudflare.net; dkim=pass header.d=bank.example';
    const email = await read([
        'Received: from mail.example',
        'authentication-results: mx.cloudflare.net; dkim=none; spf=pass',
        `Authentication-Results: ${own}`,
        'From: no-reply@bank.example',
        `Authentication-Results: ${own}`,
    ]);
    assert.equal(email.authentication, 'mx.cloudflare.net; dkim=none; spf=pass');
});

test('says there is no result when Cloudflare wrote none', async () => {
    const email = await read([
        `ARC-Authentication-Results: i=1; ${CLOUDFLARE}`,
        `X-Authentication-Results: ${CLOUDFLARE}`,
        'From: no-reply@bank.example',
    ]);
    assert.equal(email.authentication, null);
});

test('names no sender when the email gives two, or none', async () => {
    const two = await read(['From: ada@mail.example', 'From: no-reply@bank.example']);
    assert.equal(two.from, null);
    assert.equal((await read(['Subject: Hello'])).from, null);
});

test('a name that looks like an address is not the sender', async () => {
    const email = await read(['From: "no-reply@bank.example" <someone@mail.example>']);
    assert.equal(email.from, 'someone@mail.example');
});

test('encodes attachments', async () => {
    const parts = [
        'From: no-reply@bank.example',
        'Content-Type: multipart/mixed; boundary=b',
        '',
        '--b',
        'Content-Type: application/pdf; name="s.pdf"',
        'Content-Disposition: attachment; filename="s.pdf"',
        'Content-Transfer-Encoding: base64',
        '',
        'JVBERi0xLjQ=',
        '--b--',
        '',
    ].join('\r\n');
    const raw = new TextEncoder().encode(parts).buffer as ArrayBuffer;
    const [attachment] = (await readEmail(raw, 'ada@monimata.ng')).attachments;
    assert.equal(attachment?.filename, 's.pdf');
    assert.equal(attachment?.mimeType, 'application/pdf');
    assert.equal(attachment?.content, 'JVBERi0xLjQ=');
});
