// MoniMata - zero-based budgeting for Nigerians
// Copyright (C) 2026  MoniMata Contributors
//
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published
// by the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// This program is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU Affero General Public License for more details.
//
// You should have received a copy of the GNU Affero General Public License
// along with this program.  If not, see <https://www.gnu.org/licenses/>.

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
