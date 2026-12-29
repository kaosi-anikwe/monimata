// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Transactions added without a connection. They wait in the user's encrypted
 * store and are sent, oldest first, once the phone is online. No figure
 * counts them until the API has them. Adding is the only change that waits;
 * signing out erases the ones that haven't gone.
 */
import { onlineManager, type QueryClient } from "@tanstack/react-query";
import * as Crypto from "expo-crypto";
import { router } from "expo-router";
import { useEffect } from "react";
import { AppState } from "react-native";
import { create } from "zustand";

import { earnStreak } from "@/features/streak";
import { errorMessage, isApiError, type ApiErrorKind } from "@/lib/api/errors";
import { useSession } from "@/lib/auth/session";
import { queryClient } from "@/lib/query/queryClient";
import { userStorage } from "@/lib/storage/storage";

import { refreshTransactions } from "./api/transactions";
import { sendEntry, type Entry, type Sending } from "./entry";
import { say } from "./notice";

export type Waiting = Sending & {
  planId: string;
  currency: string;
  replaces: string[];
  /** A copy was sent, so the API may have it though no answer came. */
  tried: boolean;
  /** Why the API refused it. It stays until the user changes or deletes it. */
  problem: string | null;
};

const KEY = "transactions.waiting";
/** The most earlier copies the API takes. */
const MAX_REPLACES = 20;
/** How often to try again while the app is open and MoniMata can't be reached. */
const AGAIN_MS = 60_000;

/** The API never judged it: it goes again later. */
const LATER: readonly ApiErrorKind[] = [
  "offline",
  "unreachable",
  "timeout",
  "unauthorized",
  "rateLimited",
  "upgradeRequired",
  "subscriptionRequired",
  "server",
];

type State = {
  items: Waiting[];
  /** The one being sent now. */
  sending: string | null;
  /** The one open in the form, which isn't sent until the form closes. */
  held: string | null;
};

const EMPTY: State = { items: [], sending: null, held: null };

export const useWaiting = create<State>()(() => EMPTY);

function save(items: Waiting[]): void {
  const { userId } = useSession.getState();
  if (!userId) return;
  if (items.length > 0) userStorage(userId).set(KEY, JSON.stringify(items));
  else userStorage(userId).remove(KEY);
  useWaiting.setState({ items });
}

function load(userId: string | null): void {
  let items: Waiting[] = [];
  const stored = userId ? userStorage(userId).getString(KEY) : undefined;
  if (stored) {
    try {
      items = JSON.parse(stored) as Waiting[];
    } catch {
      // Unreadable: nothing to send.
    }
  }
  useWaiting.setState({ ...EMPTY, items });
}

load(useSession.getState().userId);
useSession.subscribe((state, previous) => {
  if (state.userId !== previous.userId) load(state.userId);
});

const change = (id: string, to: Partial<Waiting>) =>
  save(
    useWaiting
      .getState()
      .items.map((item) => (item.id === id ? { ...item, ...to } : item)),
  );

/** Whether a failed send should wait for a connection instead of being shown. */
export function shouldWait(error: unknown): boolean {
  return (
    isApiError(error) &&
    (error.kind === "offline" ||
      error.kind === "unreachable" ||
      error.kind === "timeout")
  );
}

export function wait(item: Waiting): void {
  save([...useWaiting.getState().items, item]);
}

export function dropWaiting(id: string): void {
  save(useWaiting.getState().items.filter((item) => item.id !== id));
}

/** Forgets what waits for a plan that's gone. */
export function dropWaitingOf(planId: string): void {
  const { items } = useWaiting.getState();
  if (items.some((item) => item.planId === planId)) {
    save(items.filter((item) => item.planId !== planId));
  }
}

/**
 * Saves the user's changes to one that's waiting. A copy already sent may have
 * arrived, so the changed one is a new one that takes its place.
 */
export function changeWaiting(id: string, entry: Entry, at: string): void {
  const item = useWaiting.getState().items.find((i) => i.id === id);
  if (!item) return;
  change(id, {
    entry,
    at,
    problem: null,
    ...(item.tried
      ? {
          id: Crypto.randomUUID(),
          replaces: [...item.replaces, id].slice(-MAX_REPLACES),
          tried: false,
        }
      : {}),
  });
}

let running: Promise<void> | null = null;

/** Sends what's waiting, one at a time. Does nothing offline. */
export function sendWaiting(client: QueryClient = queryClient): Promise<void> {
  running ??= send(client).finally(() => {
    running = null;
  });
  return running;
}

async function send(client: QueryClient): Promise<void> {
  const { userId } = useSession.getState();
  const same = () => useSession.getState().userId === userId;
  let sent = 0;
  let refused = 0;
  while (onlineManager.isOnline() && userId) {
    const { items, held } = useWaiting.getState();
    const next = items.find((item) => !item.problem && item.id !== held);
    if (!next) break;
    // Before it goes: the app can be closed before the answer comes.
    change(next.id, { tried: true });
    useWaiting.setState({ sending: next.id });
    try {
      const { streak } = await sendEntry(next.planId, next);
      if (!same()) return;
      earnStreak(streak);
      dropWaiting(next.id);
      sent += 1;
    } catch (error) {
      if (!same()) return;
      if (isApiError(error) && LATER.includes(error.kind)) break;
      change(next.id, { problem: errorMessage(error) });
      refused += 1;
    } finally {
      if (same()) useWaiting.setState({ sending: null });
    }
  }
  if (sent > 0) await refreshTransactions(client);
  if (refused > 0) {
    say(
      refused === 1
        ? "A waiting transaction couldn't be sent."
        : `${refused} waiting transactions couldn't be sent.`,
      {
        label: "See why",
        run: () =>
          router.dismissTo({
            pathname: "/transactions",
            params: { at: String(Date.now()) },
          }),
      },
    );
  } else if (sent > 0) {
    say(
      sent === 1
        ? "Your waiting transaction was sent."
        : `Your ${sent} waiting transactions were sent.`,
    );
  }
}

/**
 * Sends what's waiting whenever it might get through: when the app opens or
 * comes back, when the phone is online again, and every minute while something
 * waits. Mount once, in the signed-in app.
 */
export function useSendWaiting(): void {
  const some = useWaiting((state) => state.items.some((i) => !i.problem));
  const held = useWaiting((state) => state.held);
  useEffect(() => {
    if (!some || held) return;
    void sendWaiting();
    const timer = setInterval(() => void sendWaiting(), AGAIN_MS);
    const offline = onlineManager.subscribe((online) => {
      if (online) void sendWaiting();
    });
    const appState = AppState.addEventListener("change", (status) => {
      if (status === "active") void sendWaiting();
    });
    return () => {
      clearInterval(timer);
      offline();
      appState.remove();
    };
  }, [some, held]);
}
