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

/**
 * When the user's access ends (ms since the epoch), from the `acc` claim:
 * null without access (Q73).
 */
export function accessUntilOf(token: string | null): number | null {
  if (!token) return null;
  const acc = payload(token)?.acc;
  return typeof acc === "number" && acc > 0 ? acc * 1000 : null;
}
