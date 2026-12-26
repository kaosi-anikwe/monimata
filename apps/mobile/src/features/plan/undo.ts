// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * This session's changes to the budget, for undo and redo, like
 * YNAB's: kept in memory only, per plan, and forgotten at sign-out. Making a
 * new change clears what could be redone. The snackbar shows the latest
 * step with the way back.
 */
import { create } from "zustand";

import { useSession } from "@/lib/auth/session";
import { messageText, type AmountMessage } from "@/lib/preferences/amounts";

export type UndoEntry = {
  planId: string;
  changeId: string;
  message: AmountMessage;
};

/** The snackbar: what just happened, and Undo or Redo. */
export type Notice = {
  key: number;
  message: AmountMessage;
  action: "undo" | "redo";
};

type UndoStack = {
  done: UndoEntry[];
  undone: UndoEntry[];
  notice: Notice | null;
  stepped: (way: "undo" | "redo", planId: string) => void;
};

let noticeKey = 0;

export const useUndoStack = create<UndoStack>()((set, get) => ({
  done: [],
  undone: [],
  notice: null,
  stepped: (way, planId) => {
    const { done, undone } = get();
    const from = way === "undo" ? done : undone;
    const at = from.findLastIndex((e) => e.planId === planId);
    const entry = from[at];
    if (!entry) return;
    const rest = from.filter((_, i) => i !== at);
    set(
      way === "undo"
        ? {
            done: rest,
            undone: [...undone, entry],
            notice: {
              key: ++noticeKey,
              message: (hidden) =>
                `Undone: ${messageText(entry.message, hidden)}`,
              action: "redo",
            },
          }
        : {
            undone: rest,
            done: [...done, entry],
            notice: {
              key: ++noticeKey,
              message: entry.message,
              action: "undo",
            },
          },
    );
  },
}));

/** A change was made: it can be undone, and nothing of this plan's can be redone. */
export function recordChange(
  planId: string,
  changeId: string,
  message: AmountMessage,
): void {
  useUndoStack.setState((state) => ({
    done: [...state.done, { planId, changeId, message }],
    undone: state.undone.filter((e) => e.planId !== planId),
    notice: { key: ++noticeKey, message, action: "undo" },
  }));
}

/** Nothing done in the plan so far can be undone any more. */
export function forgetChanges(planId: string): void {
  const others = (entries: UndoEntry[]) =>
    entries.filter((e) => e.planId !== planId);
  useUndoStack.setState(({ done, undone }) => ({
    done: others(done),
    undone: others(undone),
    notice: null,
  }));
}

export function dismissNotice(key: number): void {
  useUndoStack.setState((state) =>
    state.notice?.key === key ? { notice: null } : {},
  );
}

// Another person may sign in on this phone: their undo starts empty. In another
// plan, the snackbar's Undo would take back that plan's latest change.
useSession.subscribe((state, previous) => {
  if (previous.status === "signedIn" && state.status !== "signedIn") {
    useUndoStack.setState({ done: [], undone: [], notice: null });
  } else if (state.planId !== previous.planId) {
    useUndoStack.setState({ notice: null });
  }
});
