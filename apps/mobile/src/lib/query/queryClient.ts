// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { QueryClient } from "@tanstack/react-query";

import { isApiError, type ApiErrorKind } from "../api/errors";

declare module "@tanstack/react-query" {
  interface Register {
    queryMeta: {
      /** `false` keeps a query out of the on-device cache (say, a search). */
      persist?: boolean;
    };
  }
}

/** Failures worth retrying: the request may succeed if sent again. */
const RETRYABLE: ReadonlySet<ApiErrorKind> = new Set([
  "unreachable",
  "timeout",
  "server",
]);

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // The on-device cache drops data older than 30 days when it saves and
        // restores (see persistence.ts); in memory, queries stay until then.
        gcTime: Infinity,
        retry: (failureCount, error) =>
          failureCount < 2 && isApiError(error) && RETRYABLE.has(error.kind),
      },
      mutations: {
        // Changes need a connection (ADR 0001). They fail at once when offline
        // instead of pausing to be sent later.
        networkMode: "always",
        retry: false,
      },
    },
  });
}

/** The app's query client. Tests create their own with `createQueryClient`. */
export const queryClient = createQueryClient();
