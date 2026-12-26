// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Exchanges the refresh token for a new pair. The auth hub keeps one refresh
 * token per user and treats a reused one as stolen, so concurrent callers
 * share a single request.
 */
import { authUrl, requireUrl } from "../config";
import { isApiError } from "../api/errors";
import { plainFetch, requestJson } from "../api/json";
import { getRefreshToken, saveTokens } from "./tokens";
import type { TokenPair } from "./types";

let inFlight: Promise<string | null> | null = null;
let onRejected: () => void = () => {};

/** Called when the hub rejects the refresh token: the session has ended. */
export function setRefreshRejectedHandler(handler: () => void): void {
  onRejected = handler;
}

/**
 * A new access token, or null when the session has ended. Throws an
 * `ApiError` when the hub can't be reached, so being offline never ends it.
 */
export function refreshAccessToken(): Promise<string | null> {
  inFlight ??= refresh().finally(() => {
    inFlight = null;
  });
  return inFlight;
}

async function refresh(): Promise<string | null> {
  const refreshToken = await getRefreshToken();
  if (!refreshToken) {
    onRejected();
    return null;
  }
  try {
    const tokens = await requestJson<TokenPair>(plainFetch, {
      method: "POST",
      url: `${requireUrl(authUrl, "EXPO_PUBLIC_CONSOLE_URL")}/auth/refresh`,
      body: { refresh_token: refreshToken },
    });
    await saveTokens(tokens);
    return tokens.access_token;
  } catch (error) {
    if (
      isApiError(error) &&
      (error.kind === "unauthorized" ||
        error.kind === "forbidden" ||
        error.kind === "validation")
    ) {
      onRejected();
      return null;
    }
    throw error;
  }
}
