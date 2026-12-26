// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * What the snackbar says after a transaction is added, changed or deleted.
 * Adding closes its screen, so the message waits here for the one behind it.
 */
import type { TransactionDetail } from "@monimata/shared-types";
import { create } from "zustand";

import { apiRequest } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/errors";
import { useSession } from "@/lib/auth/session";
import type { AmountMessage } from "@/lib/preferences/amounts";
import { queryClient } from "@/lib/query/queryClient";

import { refreshTransactions } from "./api/transactions";

export type NoticeAction = { label: string; run: () => void };

export type TransactionNotice = {
  key: number;
  message: AmountMessage;
  action?: NoticeAction;
};

/**
 * Longer than any stays up. One the user moved on from isn't old news on the
 * next screen that would show it.
 */
const FORGET_MS = 15_000;

let key = 0;
let forgetting: ReturnType<typeof setTimeout> | undefined;

export const useTransactionNotice = create<{
  notice: TransactionNotice | null;
}>()(() => ({ notice: null }));

export function say(message: AmountMessage, action?: NoticeAction): void {
  const said = ++key;
  useTransactionNotice.setState({ notice: { key: said, message, action } });
  clearTimeout(forgetting);
  forgetting = setTimeout(() => hush(said), FORGET_MS);
}

export function hush(shown: number): void {
  useTransactionNotice.setState((state) =>
    state.notice?.key === shown ? { notice: null } : {},
  );
}

/** Undo for a transaction that was just added. */
export function undoAdding(planId: string, tx: TransactionDetail) {
  const run = async () => {
    try {
      await takeBack(planId, tx);
      say("Undone");
    } catch (error) {
      say(errorMessage(error));
    }
    void refreshTransactions(queryClient);
  };
  return { label: "Undo", run: () => void run() } satisfies NoticeAction;
}

/**
 * Takes back what was just added, with its repeat. A Transfer may have used a
 * transaction the bank had already reported: that one stays, and only the
 * Transfer goes.
 */
async function takeBack(planId: string, tx: TransactionDetail): Promise<void> {
  const path = { path: { plan_id: planId, tx_id: tx.id } };
  if (tx.transfer_id && !tx.recorded_half) {
    if (tx.repeat) {
      await apiRequest(
        "delete",
        "/plans/{plan_id}/transactions/{tx_id}/repeat",
        { params: path },
      );
    }
    await apiRequest(
      "delete",
      "/plans/{plan_id}/transactions/{tx_id}/transfer",
      { params: path },
    );
  } else {
    await apiRequest("delete", "/plans/{plan_id}/transactions/{tx_id}", {
      params: { ...path, query: { stop_repeat: true } },
    });
  }
}

// Another person may sign in on this phone, or another plan open: the message
// was the last one's.
useSession.subscribe((state, previous) => {
  if (
    (previous.status === "signedIn" && state.status !== "signedIn") ||
    state.planId !== previous.planId
  ) {
    useTransactionNotice.setState({ notice: null });
  }
});
