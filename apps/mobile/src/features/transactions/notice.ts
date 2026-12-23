/**
 * What the snackbar says after a transaction is added or deleted. Adding
 * closes its screen, so the message waits here for the one behind it.
 */
import type { TransactionDetail } from "@monimata/shared-types";
import { create } from "zustand";

import { apiRequest } from "@/lib/api/client";
import { useSession } from "@/lib/auth/session";

export type TransactionNotice = {
  key: number;
  message: string;
  /** The transaction that was added, for Undo. */
  added?: TransactionDetail;
};

let key = 0;

export const useTransactionNotice = create<{
  notice: TransactionNotice | null;
}>()(() => ({ notice: null }));

export function say(message: string, added?: TransactionDetail): void {
  useTransactionNotice.setState({ notice: { key: ++key, message, added } });
}

export function hush(shown: number): void {
  useTransactionNotice.setState((state) =>
    state.notice?.key === shown ? { notice: null } : {},
  );
}

/**
 * Takes back what was just added. A Transfer may have used a transaction the
 * bank had already reported: that one stays, and only the Transfer goes.
 */
export async function undoAdded(
  planId: string,
  tx: TransactionDetail,
): Promise<void> {
  const path = { params: { path: { plan_id: planId, tx_id: tx.id } } };
  if (tx.transfer_id && !tx.recorded_half) {
    await apiRequest(
      "delete",
      "/plans/{plan_id}/transactions/{tx_id}/transfer",
      path,
    );
  } else {
    await apiRequest("delete", "/plans/{plan_id}/transactions/{tx_id}", path);
  }
}

// Another person may sign in on this phone: the message was the last one's.
useSession.subscribe((state, previous) => {
  if (previous.status === "signedIn" && state.status !== "signedIn") {
    useTransactionNotice.setState({ notice: null });
  }
});
