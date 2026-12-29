// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The Streak that adding or changing a transaction has just moved on. The
 * form that did it closes, so it waits here for the screen behind to
 * celebrate. Review celebrates its own answers.
 */
import type { Streak } from "@monimata/shared-types";
import { create } from "zustand";

import { useSession } from "@/lib/auth/session";
import { queryClient } from "@/lib/query/queryClient";

import { keepStreak } from "./api/streak";

/** One no screen showed by then is old news on the next. */
const FORGET_MS = 15_000;

let forgetting: ReturnType<typeof setTimeout> | undefined;

export const useEarned = create<{ streak: Streak | null }>()(() => ({
  streak: null,
}));

/** `streak` as the API sent it: null when today counted already. */
export function earnStreak(streak: Streak | null | undefined): void {
  if (!streak) return;
  keepStreak(queryClient, streak);
  useEarned.setState({ streak });
  clearTimeout(forgetting);
  forgetting = setTimeout(forgetEarned, FORGET_MS);
}

/** A screen is showing it, for as long as it takes. */
export const earnedIsShowing = (): void => clearTimeout(forgetting);

export function forgetEarned(): void {
  clearTimeout(forgetting);
  useEarned.setState({ streak: null });
}

// Another person may sign in on this phone.
useSession.subscribe((state, previous) => {
  if (state.userId !== previous.userId) forgetEarned();
});
