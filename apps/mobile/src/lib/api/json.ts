// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * JSON requests outside the generated API client: the auth hub's routes.
 */
import { onlineManager } from "@tanstack/react-query";

import { ApiError } from "./errors";
import { createAuthFetch, type AuthFetch } from "./fetch";
import { markSubscriptionRequired } from "./subscription";
import { markUpgradeRequired } from "./upgrade";

/** For requests that carry no stored token: headers, timeout and errors only. */
export const plainFetch: AuthFetch = createAuthFetch({
  getAccessToken: async () => null,
  refreshAccessToken: async () => null,
  isOnline: () => onlineManager.isOnline(),
  onUpgradeRequired: markUpgradeRequired,
  onSubscriptionRequired: markSubscriptionRequired,
});

type JsonRequest = {
  method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  url: string;
  body?: unknown;
  headers?: Record<string, string>;
};

/** Sends a JSON request; throws an `ApiError` for any non-2xx response. */
export async function requestJson<T>(
  fetchFn: AuthFetch,
  { method, url, body, headers }: JsonRequest,
): Promise<T> {
  const request = new Request(url, {
    method,
    headers: {
      Accept: "application/json",
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const response = await fetchFn(request);
  const text = await response.text();
  let parsed: unknown;
  try {
    parsed = text ? JSON.parse(text) : undefined;
  } catch {
    parsed = undefined;
  }
  if (!response.ok) throw ApiError.fromResponse(response.status, parsed);
  return parsed as T;
}
