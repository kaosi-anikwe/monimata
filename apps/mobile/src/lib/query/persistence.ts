// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Saves the query cache to the signed-in user's encrypted store, so the app
 * opens with the data it last loaded and stays readable offline (ADR 0001).
 */
import {
  defaultShouldDehydrateQuery,
  type Query,
  type QueryClient,
} from "@tanstack/react-query";
import {
  persistQueryClient,
  type PersistedClient,
  type Persister,
} from "@tanstack/react-query-persist-client";
import { AppState } from "react-native";
import type { MMKV } from "react-native-mmkv";

const CACHE_KEY = "query-cache";
/**
 * Add one when a response the app saves changes in a way its screens rely on
 * (a new field, a renamed one). A release drops the cache by its version, but
 * two builds of the same version would open with the old response.
 */
const SAVED_SHAPE = 4;
const DAY = 24 * 60 * 60 * 1000;

/** Cached data older than this is dropped. */
export const CACHE_MAX_AGE = 30 * DAY;

function isFresh(dataUpdatedAt: number, now = Date.now()): boolean {
  return now - dataUpdatedAt < CACHE_MAX_AGE;
}

/** Successful queries younger than 30 days, unless marked `meta: { persist: false }`. */
export function shouldPersistQuery(query: Query): boolean {
  return (
    defaultShouldDehydrateQuery(query) &&
    query.meta?.persist !== false &&
    isFresh(query.state.dataUpdatedAt)
  );
}

export type MmkvPersister = Persister & {
  /** Writes a pending save now instead of after the throttle. */
  flush: () => void;
};

/** Saves at most once per `throttleMs`; `flush` writes at once. */
export function createMmkvPersister(
  storage: MMKV,
  { throttleMs = 1000 }: { throttleMs?: number } = {},
): MmkvPersister {
  let pending: PersistedClient | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  function cancel() {
    if (timer) clearTimeout(timer);
    timer = null;
  }

  function flush() {
    cancel();
    if (pending) storage.set(CACHE_KEY, JSON.stringify(pending));
    pending = null;
  }

  return {
    persistClient(client) {
      pending = client;
      timer ??= setTimeout(flush, throttleMs);
    },
    restoreClient() {
      const saved = storage.getString(CACHE_KEY);
      if (!saved) return undefined;
      // A parse error makes React Query remove the saved cache.
      const client = JSON.parse(saved) as PersistedClient;
      const now = Date.now();
      client.clientState.queries = client.clientState.queries.filter((query) =>
        isFresh(query.state.dataUpdatedAt, now),
      );
      return client;
    },
    removeClient() {
      cancel();
      pending = null;
      storage.remove(CACHE_KEY);
    },
    flush,
  };
}

/**
 * Restores the saved cache into `queryClient`, then saves every change.
 * A cache saved by another version of the app is discarded.
 * Resolves, once restored, to a function that stops saving.
 */
export async function persistCache(
  queryClient: QueryClient,
  storage: MMKV,
  appVersion: string,
): Promise<() => void> {
  const persister = createMmkvPersister(storage);
  const [unsubscribe, restored] = persistQueryClient({
    queryClient,
    persister,
    maxAge: CACHE_MAX_AGE,
    buster: `${appVersion}/${SAVED_SHAPE}`,
    dehydrateOptions: { shouldDehydrateQuery: shouldPersistQuery },
  });
  // The phone may end the app any time after it leaves the foreground.
  const appState = AppState.addEventListener("change", (status) => {
    if (status !== "active") persister.flush();
  });
  try {
    await restored;
  } catch {
    // Unreadable: React Query has already removed it, so start empty.
  }
  return () => {
    unsubscribe();
    appState.remove();
    persister.flush();
  };
}
