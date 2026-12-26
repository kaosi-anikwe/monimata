// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/** What the add and edit form holds, and sending it to the API. */
import type { RepeatPayload, TransactionDetail } from "@monimata/shared-types";

import { apiRequest } from "@/lib/api/client";

import type { Way } from "./components/AmountHero";

/** Stands for the cash account a withdrawal makes when there isn't one. */
export const NEW_CASH = "new-cash";

/** What the user entered, checked and ready to send. */
export type Entry = {
  way: Way;
  /** Milliunits, positive. */
  amount: number;
  accountId: string;
  /** A Transfer's other account; NEW_CASH for one to be made. */
  toAccountId: string | null;
  categoryId: string | null;
  splits: { category_id: string; amount: number; memo?: string }[] | null;
  /** "YYYY-MM-DD". */
  day: string;
  /** "HH:MM" on the 24-hour clock. */
  time: string;
  description: string;
  memo: string;
  repeat: RepeatPayload | null;
  /** It was filled in from a receipt, with the reference that had, if any. */
  receipt?: { reference: string | null } | null;
};

export type Sending = {
  /** Made here, so the API adds a second copy of this only once. */
  id: string;
  /** Earlier copies, changed since, that may have reached the API. */
  replaces?: string[];
  entry: Entry;
  /** The moment it's dated, ISO. */
  at: string;
};

/** Adds what the user entered: a transaction, or a Transfer's two halves. */
export function sendEntry(
  planId: string,
  { id, replaces = [], entry, at }: Sending,
): Promise<TransactionDetail> {
  const params = { path: { plan_id: planId } };
  const same = {
    id,
    replaces,
    amount: entry.amount,
    date: at,
    memo: entry.memo || null,
    repeat: entry.repeat,
  };
  if (entry.way === "transfer") {
    return apiRequest("post", "/plans/{plan_id}/transactions/transfers", {
      params,
      body: {
        ...same,
        from_account_id: entry.accountId,
        to_account_id:
          entry.toAccountId === NEW_CASH ? null : entry.toAccountId,
      },
    });
  }
  return apiRequest("post", "/plans/{plan_id}/transactions/manual", {
    params,
    body: {
      ...same,
      account_id: entry.accountId,
      type: entry.way === "out" ? "debit" : "credit",
      narration: entry.description,
      category_id: entry.categoryId,
      splits: entry.splits,
      from_receipt: !!entry.receipt,
      reference: entry.receipt?.reference ?? null,
    },
  });
}
