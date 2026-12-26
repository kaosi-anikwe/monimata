// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { onlineManager } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";

/** Whether the phone is online, as React Query sees it (lib/query/managers). */
export function useOnline(): boolean {
  return useSyncExternalStore(
    (onChange) => onlineManager.subscribe(onChange),
    () => onlineManager.isOnline(),
  );
}

/**
 * Waits for the phone to be online, for a request that follows a system
 * screen such as the file picker: Android cuts the app's connection while
 * another app is in front, and it takes a moment to come back. Gives up
 * after `timeoutMs`, leaving the request to say the phone is offline.
 */
export function waitUntilOnline(timeoutMs = 3000): Promise<void> {
  if (onlineManager.isOnline()) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      unsubscribe();
      resolve();
    };
    const timer = setTimeout(done, timeoutMs);
    const unsubscribe = onlineManager.subscribe((online) => {
      if (online) done();
    });
  });
}
