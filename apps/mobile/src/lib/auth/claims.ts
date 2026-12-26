// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Reads the auth hub's claims from an access token. The app trusts the token
 * it was given; the API checks the signature (and the subscription itself).
 */

function payload(token: string): Record<string, unknown> | null {
  const part = token.split(".")[1];
  if (!part) return null;
  try {
    const base64 = part.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const json = decodeURIComponent(
      Array.from(
        atob(padded),
        (c) => `%${c.charCodeAt(0).toString(16).padStart(2, "0")}`,
      ).join(""),
    );
    const value: unknown = JSON.parse(json);
    return value && typeof value === "object"
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

const time = (claim: unknown): number | null =>
  typeof claim === "number" && claim > 0 ? claim * 1000 : null;

/**
 * When the user's access ends (ms since the epoch), from the `acc` claim: their
 * own subscription, or that of someone who shares a plan with them. Null
 * without access.
 */
export function accessUntilOf(token: string | null): number | null {
  return token ? time(payload(token)?.acc) : null;
}

/**
 * When the user's own trial or subscription ends, from the `own` claim: what
 * lets them have plans of their own. Null without one.
 */
export function ownAccessUntilOf(token: string | null): number | null {
  return token ? time(payload(token)?.own) : null;
}
