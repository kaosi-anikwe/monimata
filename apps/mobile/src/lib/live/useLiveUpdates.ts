// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
  focusManager,
  onlineManager,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { useEffect } from "react";

import { apiKey } from "../api/client";
import { REPORTS } from "../api/reports";
import { useHasAccess, useSession } from "../auth/session";
import { openLive } from "./socket";

/** The queries behind each name the API sends. */
const QUERIES: Record<string, readonly (readonly string[])[]> = {
  transactions: [
    apiKey("/plans/{plan_id}/transactions"),
    apiKey("/plans/{plan_id}/transactions/{tx_id}"),
    apiKey("/plans/{plan_id}/review"),
    apiKey("/plans/{plan_id}/review/count"),
    apiKey("/streak"),
    ...REPORTS,
  ],
  budget: [apiKey("/plans/{plan_id}/budget")],
  accounts: [apiKey("/plans/{plan_id}/accounts"), apiKey("/alerts/held")],
  nudges: [["nudges"], apiKey("/nudges/unread")],
  ai: [apiKey("/ai")],
  plan: [
    apiKey("/plans/{plan_id}"),
    apiKey("/plans/{plan_id}/together"),
    apiKey("/plans"),
  ],
};

function readAgain(queryClient: QueryClient, keys: readonly string[]) {
  for (const key of keys) {
    for (const queryKey of QUERIES[key] ?? []) {
      void queryClient.invalidateQueries({ queryKey });
    }
  }
}

/**
 * Keeps what's on screen up to date while the app is open (mount once, in
 * the signed-in layout). It disconnects in the background and offline, and
 * reads everything again once it's back, for what changed meanwhile.
 */
export function useLiveUpdates(): void {
  const queryClient = useQueryClient();
  const userId = useSession((state) => state.userId);
  const allowed = useHasAccess();

  useEffect(() => {
    if (!userId || !allowed) return;
    let close: (() => void) | null = null;
    let missed = false;
    const all = () => readAgain(queryClient, Object.keys(QUERIES));
    const update = () => {
      const wanted = focusManager.isFocused() && onlineManager.isOnline();
      if (wanted && !close) {
        if (missed) all();
        close = openLive({
          onEvent: ({ keys }) => readAgain(queryClient, keys),
          onReconnect: all,
        });
      } else if (!wanted && close) {
        close();
        close = null;
        missed = true;
      }
    };
    update();
    const stopFocus = focusManager.subscribe(update);
    const stopOnline = onlineManager.subscribe(update);
    return () => {
      stopFocus();
      stopOnline();
      close?.();
    };
  }, [queryClient, userId, allowed]);
}
