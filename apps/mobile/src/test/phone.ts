// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The phone the data-layer tests run on. Its keychain and MMKV files live
 * outside the module registry (jest.setup.js), so `launchApp()` can start the
 * app again with memory lost and the disk kept, as after the phone ends it.
 */
/* eslint-disable @typescript-eslint/no-require-imports -- a fresh module registry per launch */
import type { onlineManager, QueryClient } from "@tanstack/react-query";

import { resetStore } from "./purchases";

type Phone = {
  keychain: Map<string, string>;
  files: Map<string, Map<string, unknown>>;
  /** Increases with each launch; an earlier run's writes are dropped. */
  run: number;
};

export const phone = (globalThis as unknown as { __phone: Phone }).__phone;

let running: App | null = null;
const launched: App[] = [];

/** A phone the app has never run on. */
export function wipePhone(): void {
  end();
  phone.keychain.clear();
  phone.files.clear();
  resetStore();
}

/** Ends the running app: its requests stop and it can't write any more. */
function end(): void {
  phone.run += 1;
  if (!running) return;
  running.onlineManager.setOnline(false);
  void running.queryClient.cancelQueries();
  running = null;
}

// After the last test, end the app and drop every run's throttled cache save,
// whose timer would otherwise keep the Jest worker alive.
afterAll(async () => {
  end();
  await new Promise((resolve) => setTimeout(resolve, 0));
  for (const app of launched.splice(0)) app.toBackground();
});

/** What an MMKV store holds on disk, or undefined when it has no file. */
export function storeFile(id: string): Map<string, unknown> | undefined {
  return phone.files.get(id);
}

/** One run of the app: its data-layer modules, loaded fresh. */
export type App = {
  session: typeof import("@/lib/auth/session");
  gateway: typeof import("@/lib/auth/gateway");
  client: typeof import("@/lib/api/client");
  storage: typeof import("@/lib/storage/storage");
  tokens: typeof import("@/lib/auth/tokens");
  queryClient: QueryClient;
  onlineManager: typeof onlineManager;
  /** The app leaves the foreground: the query cache is written at once. */
  toBackground: () => void;
  /** The app comes back to the foreground. */
  toForeground: () => void;
};

/** Starts the app with fresh modules: nothing in memory, the disk as it was. */
export function launchApp(): App {
  end();
  jest.resetModules();
  const { AppState } = require("react-native") as typeof import("react-native");
  const app: App = {
    session:
      require("@/lib/auth/session") as typeof import("@/lib/auth/session"),
    gateway:
      require("@/lib/auth/gateway") as typeof import("@/lib/auth/gateway"),
    client: require("@/lib/api/client") as typeof import("@/lib/api/client"),
    storage:
      require("@/lib/storage/storage") as typeof import("@/lib/storage/storage"),
    tokens: require("@/lib/auth/tokens") as typeof import("@/lib/auth/tokens"),
    queryClient: (
      require("@/lib/query/queryClient") as typeof import("@/lib/query/queryClient")
    ).queryClient,
    onlineManager: (
      require("@tanstack/react-query") as typeof import("@tanstack/react-query")
    ).onlineManager,
    toBackground() {
      changeTo("background");
    },
    toForeground() {
      changeTo("active");
    },
  };
  function changeTo(status: "active" | "background") {
    const addListener = jest.mocked(AppState.addEventListener);
    for (const [type, listener] of addListener.mock.calls) {
      if (type === "change") listener(status);
    }
  }
  running = app;
  launched.push(app);
  return app;
}
