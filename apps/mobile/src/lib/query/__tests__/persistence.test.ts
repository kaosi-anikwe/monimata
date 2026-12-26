// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { PersistedClient } from "@tanstack/react-query-persist-client";
import { createMMKV } from "react-native-mmkv";

import {
  CACHE_MAX_AGE,
  createMmkvPersister,
  persistCache,
} from "../persistence";
import { createQueryClient } from "../queryClient";

let stores = 0;
const newStore = () => createMMKV({ id: `persistence-test-${(stores += 1)}` });

const DAY = 24 * 60 * 60 * 1000;
const VERSION = "0.9.0";

/** Saves what `fill` puts in a query client, then restores it into a new one. */
async function saveAndRestore(
  fill: (client: ReturnType<typeof createQueryClient>) => Promise<void> | void,
  { restoreVersion = VERSION, restoreAt = Date.now() } = {},
) {
  const store = newStore();
  const saving = createQueryClient();
  const stopSaving = await persistCache(saving, store, VERSION);
  await fill(saving);
  stopSaving();

  jest.spyOn(Date, "now").mockReturnValue(restoreAt);
  const restored = createQueryClient();
  const stop = await persistCache(restored, store, restoreVersion);
  stop();
  jest.restoreAllMocks();
  return { restored, store };
}

it("restores the queries saved last time", async () => {
  const { restored } = await saveAndRestore((client) => {
    client.setQueryData(["get", "/accounts", null], [{ id: "account-1" }]);
  });
  expect(restored.getQueryData(["get", "/accounts", null])).toEqual([
    { id: "account-1" },
  ]);
});

it("leaves out failed queries and those marked persist: false", async () => {
  const { restored } = await saveAndRestore(async (client) => {
    await client.fetchQuery({
      queryKey: ["search", "rent"],
      queryFn: async () => ["Rent"],
      meta: { persist: false },
    });
    await client
      .fetchQuery({
        queryKey: ["failing"],
        queryFn: async (): Promise<number> => {
          throw new Error("no");
        },
        retry: false,
      })
      .catch(() => {});
    client.setQueryData(["kept"], 1);
  });
  expect(restored.getQueryState(["search", "rent"])).toBeUndefined();
  expect(restored.getQueryState(["failing"])).toBeUndefined();
  expect(restored.getQueryData(["kept"])).toBe(1);
});

it("drops data older than 30 days", async () => {
  const now = Date.now();
  const { restored } = await saveAndRestore(
    (client) => {
      client.setQueryData(["too-old"], 1, {
        updatedAt: now - CACHE_MAX_AGE - DAY,
      });
      client.setQueryData(["older-by-restore"], 2, {
        updatedAt: now - 29 * DAY,
      });
      client.setQueryData(["recent"], 3, { updatedAt: now - DAY });
    },
    { restoreAt: now + 2 * DAY },
  );
  expect(restored.getQueryData(["too-old"])).toBeUndefined();
  expect(restored.getQueryData(["older-by-restore"])).toBeUndefined();
  expect(restored.getQueryData(["recent"])).toBe(3);
});

it("discards a cache whose responses have an older shape", async () => {
  const store = newStore();
  // As a build of this version saved it, before the shape was counted.
  store.set(
    "query-cache",
    JSON.stringify({
      timestamp: Date.now(),
      buster: VERSION,
      clientState: { queries: [], mutations: [] },
    }),
  );
  const stop = await persistCache(createQueryClient(), store, VERSION);
  stop();
  expect(store.getString("query-cache")).toBeUndefined();
});

it("discards a cache saved by another app version", async () => {
  const { restored, store } = await saveAndRestore(
    (client) => {
      client.setQueryData(["kept"], 1);
    },
    { restoreVersion: "0.9.1" },
  );
  expect(restored.getQueryData(["kept"])).toBeUndefined();
  expect(store.getString("query-cache")).toBeUndefined();
});

it("starts empty when the saved cache can't be read", async () => {
  const store = newStore();
  store.set("query-cache", "{not json");
  const client = createQueryClient();
  const stop = await persistCache(client, store, VERSION);
  stop();
  expect(client.getQueryCache().getAll()).toEqual([]);
  expect(store.getString("query-cache")).toBeUndefined();
});

describe("createMmkvPersister", () => {
  const saved = (n: number): PersistedClient => ({
    timestamp: n,
    buster: VERSION,
    clientState: { queries: [], mutations: [] },
  });

  afterEach(() => jest.useRealTimers());

  it("writes at most once a second, and at once when flushed", () => {
    jest.useFakeTimers();
    const store = newStore();
    const set = jest.spyOn(store, "set");
    const persister = createMmkvPersister(store);

    void persister.persistClient(saved(1));
    void persister.persistClient(saved(2));
    expect(set).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1000);
    expect(set).toHaveBeenCalledTimes(1);
    expect(JSON.parse(store.getString("query-cache")!).timestamp).toBe(2);

    void persister.persistClient(saved(3));
    persister.flush();
    expect(set).toHaveBeenCalledTimes(2);
    expect(JSON.parse(store.getString("query-cache")!).timestamp).toBe(3);
  });

  it("drops a pending write when the cache is removed", () => {
    jest.useFakeTimers();
    const store = newStore();
    const persister = createMmkvPersister(store);
    void persister.persistClient(saved(1));
    void persister.removeClient();
    jest.advanceTimersByTime(1000);
    expect(store.getString("query-cache")).toBeUndefined();
  });
});
