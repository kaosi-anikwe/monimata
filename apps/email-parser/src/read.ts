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

import PostalMime from 'postal-mime';

function arrayBufferToBase64(buffer: string | ArrayBuffer | Uint8Array): string {
    if (typeof buffer === 'string') return btoa(buffer);
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
}

/** What the API gets of an email that came to `to`. */
export async function readEmail(raw: ArrayBuffer, to: string) {
    const email = await new PostalMime().parse(raw);
    const written = (name: string) => email.headers.filter(header => header.key === name);

    return {
        to,
        // The address the email names as its sender. A second one would let it
        // show an address its signature isn't about, so then it has none.
        from: (written('from').length === 1 && email.from?.address) || null,
        // Which domains really sent it: Cloudflare checks as the email arrives
        // and puts its answer on top. Any further down came with the email.
        authentication: written('authentication-results')[0]?.value ?? null,
        subject: email.subject ?? null,
        body: email.text ?? null,
        html: email.html ?? null,
        attachments: email.attachments.map(att => ({
            filename: att.filename ?? null,
            mimeType: att.mimeType,
            disposition: att.disposition ?? null,
            contentId: att.contentId ?? null,
            content: arrayBufferToBase64(att.content),
        })),
    };
}
