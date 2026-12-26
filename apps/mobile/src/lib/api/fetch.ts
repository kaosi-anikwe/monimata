// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The `fetch` every API and auth-hub request goes through. It:
 * - adds the app version and platform headers, and the access token;
 * - fails a change at once when the phone is offline (ADR 0001);
 * - gives up after a timeout;
 * - on a 401, refreshes the token once and retries the request;
 * - turns a request that got no response into an `ApiError`.
 * HTTP error responses are returned as they are, for the caller to convert.
 */
import { appPlatform, appVersion } from "../config";
import { ApiError } from "./errors";

export type AuthFetch = (request: Request) => Promise<Response>;

export type AuthFetchOptions = {
  getAccessToken: () => Promise<string | null>;
  /**
   * A new access token, or null when the auth hub rejected the refresh token
   * (the session has ended). Throws when the hub can't be reached.
   */
  refreshAccessToken: () => Promise<string | null>;
  isOnline: () => boolean;
  onUpgradeRequired?: () => void;
  /** A 402: the user's trial or subscription has ended. */
  onSubscriptionRequired?: () => void;
  timeoutMs?: number;
  /** Defaults to the global `fetch`, read at call time. */
  fetch?: (request: Request, init?: RequestInit) => Promise<Response>;
};

const DEFAULT_TIMEOUT_MS = 20_000;
const READS = new Set(["GET", "HEAD", "OPTIONS"]);

export function setAppHeaders(headers: Headers): void {
  headers.set("X-App-Version", appVersion);
  headers.set("X-App-Platform", appPlatform);
}

export function createAuthFetch(options: AuthFetchOptions): AuthFetch {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  async function send(request: Request): Promise<Response> {
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
    // React Query cancels a request through the Request's own signal, which
    // may have fired already, while the token was being read.
    const cancel = () => controller.abort();
    if (request.signal?.aborted) cancel();
    request.signal?.addEventListener("abort", cancel);
    try {
      const fetchFn = options.fetch ?? globalThis.fetch;
      return await fetchFn(request, { signal: controller.signal });
    } catch (error) {
      if (request.signal?.aborted && !timedOut) throw error;
      throw ApiError.network({
        online: options.isOnline(),
        timedOut,
        cause: error,
      });
    } finally {
      clearTimeout(timer);
      request.signal?.removeEventListener("abort", cancel);
    }
  }

  function notice(status: number) {
    if (status === 426) options.onUpgradeRequired?.();
    if (status === 402) options.onSubscriptionRequired?.();
  }

  return async function authFetch(request) {
    if (!READS.has(request.method.toUpperCase()) && !options.isOnline()) {
      throw new ApiError("offline");
    }
    setAppHeaders(request.headers);
    const token = await options.getAccessToken();
    if (token) request.headers.set("Authorization", `Bearer ${token}`);
    // Kept unread for a retry: a request body can be sent only once.
    const retry = token ? request.clone() : null;

    const response = await send(request);
    notice(response.status);
    // Without a token, a 401 is the answer itself (say, a wrong password).
    if (response.status !== 401 || !retry) return response;

    // Another request may have refreshed the token while this one was out.
    const current = await options.getAccessToken();
    const freshToken =
      current && current !== token
        ? current
        : await options.refreshAccessToken();
    if (!freshToken) return response;
    retry.headers.set("Authorization", `Bearer ${freshToken}`);
    const retried = await send(retry);
    notice(retried.status);
    return retried;
  };
}
