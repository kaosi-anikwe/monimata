// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * A 402 from the API or the hub means the user's trial or subscription has
 * ended. The session registers what to do about it (check with the
 * hub, which ends access in the app); the fetch layer only reports it, so it
 * needn't import the session.
 */
let handler: () => void = () => {};

export function setSubscriptionRequiredHandler(next: () => void): void {
  handler = next;
}

export function markSubscriptionRequired(): void {
  handler();
}
