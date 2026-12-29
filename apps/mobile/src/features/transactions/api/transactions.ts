// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Transactions: lists, one transaction, and every change to one. A change
 * moves balances and the budget, so each refreshes those too.
 */
import type {
  RepeatPayload,
  Transaction,
  TransactionDetail,
  TransactionPatchPayload,
  TransferMarkPayload,
} from "@monimata/shared-types";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";

import { earnStreak } from "@/features/streak";
import { apiKey, apiQuery, apiRequest } from "@/lib/api/client";
import { REPORTS } from "@/lib/api/reports";
import { useSession } from "@/lib/auth/session";

import { sendEntry, type Sending } from "../entry";

const PAGE = 30;

function usePlanId(): string {
  return useSession((state) => state.planId) ?? "";
}

/** What a list shows: everything, or one way. */
export type Show = "all" | "in" | "out";

export type Filters = {
  show?: Show;
  accountId?: string | null;
  categoryId?: string | null;
  search?: string;
  /** Calendar days, "YYYY-MM-DD", both included. */
  from?: string;
  to?: string;
};

const TYPES = {
  all: "all",
  in: "credit",
  out: "debit",
} as const satisfies Record<Show, "all" | "credit" | "debit">;

/** A list of transactions, a page at a time, for `TransactionList`. */
export type TransactionPages = ReturnType<typeof useTransactions>;

/** Transactions, newest first, a page at a time. */
export function useTransactions(filters: Filters) {
  const planId = usePlanId();
  const show = filters.show ?? "all";
  const query = {
    type: TYPES[show],
    account_id: filters.accountId ?? undefined,
    category_id: filters.categoryId ?? undefined,
    q: filters.search?.trim() || undefined,
    start_date: filters.from,
    end_date: filters.to,
    limit: PAGE,
  };
  return useInfiniteQuery({
    queryKey: [
      ...apiKey("/plans/{plan_id}/transactions"),
      { planId, ...query },
    ],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) =>
      apiRequest("get", "/plans/{plan_id}/transactions", {
        params: {
          path: { plan_id: planId },
          query: { ...query, page: pageParam },
        },
        signal,
      }),
    getNextPageParam: (last) =>
      last.page * last.limit < last.total ? last.page + 1 : undefined,
    enabled: planId !== "",
    placeholderData: (previous) => previous,
  });
}

const oneQuery = (planId: string, id: string) =>
  apiQuery("/plans/{plan_id}/transactions/{tx_id}", {
    params: { path: { plan_id: planId, tx_id: id } },
  });

export function useTransaction(id: string) {
  const planId = usePlanId();
  return useQuery({
    ...oneQuery(planId, id),
    enabled: planId !== "" && id !== "",
  });
}

/** The Plan's accounts: the same query as the Accounts tab's, so they share a cache. */
export function usePlanAccounts() {
  const planId = usePlanId();
  return useQuery({
    ...apiQuery("/plans/{plan_id}/accounts", {
      params: { path: { plan_id: planId } },
    }),
    enabled: planId !== "",
  });
}

/** Everything a changed transaction can move. */
export function refreshTransactions(queryClient: QueryClient) {
  return Promise.all(
    [
      apiKey("/plans/{plan_id}/transactions"),
      apiKey("/plans/{plan_id}/transactions/{tx_id}"),
      apiKey("/plans/{plan_id}/accounts"),
      apiKey("/plans/{plan_id}/budget"),
      apiKey("/plans/{plan_id}/review"),
      apiKey("/plans/{plan_id}/review/count"),
      apiKey("/streak"),
      ...REPORTS,
    ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
  );
}

/** The category a description likely belongs to; null when it's unclear. */
export function useSuggestedCategory(description: string, enabled: boolean) {
  const planId = usePlanId();
  const text = description.trim();
  return useQuery({
    ...apiQuery("/plans/{plan_id}/transactions/suggest-category", {
      params: { path: { plan_id: planId }, query: { description: text } },
    }),
    enabled: enabled && planId !== "" && text.length >= 2,
    meta: { persist: false },
    retry: false,
  });
}

export function useAddTransaction() {
  const queryClient = useQueryClient();
  const planId = usePlanId();
  return useMutation({
    mutationFn: (sending: Sending) => sendEntry(planId, sending),
    onSuccess: (tx) => {
      earnStreak(tx.streak);
      void refreshTransactions(queryClient);
    },
  });
}

/** Changes to one transaction. */
export function useTransactionActions(id: string) {
  const queryClient = useQueryClient();
  const planId = usePlanId();
  const path = { params: { path: { plan_id: planId, tx_id: id } } };
  const saved = (tx: TransactionDetail) => {
    queryClient.setQueryData(oneQuery(planId, tx.id).queryKey, tx);
    earnStreak(tx.streak);
    void refreshTransactions(queryClient);
  };
  return {
    edit: useMutation({
      mutationFn: (body: TransactionPatchPayload) =>
        apiRequest("patch", "/plans/{plan_id}/transactions/{tx_id}", {
          ...path,
          body,
        }),
      onSuccess: saved,
    }),
    findMatches: useMutation({
      mutationFn: (accountId: string): Promise<Transaction[]> =>
        apiRequest(
          "get",
          "/plans/{plan_id}/transactions/{tx_id}/transfer/matches",
          { params: { ...path.params, query: { account_id: accountId } } },
        ),
    }),
    markTransfer: useMutation({
      mutationFn: (body: TransferMarkPayload) =>
        apiRequest("post", "/plans/{plan_id}/transactions/{tx_id}/transfer", {
          ...path,
          body,
        }),
      onSuccess: saved,
    }),
    unmarkTransfer: useMutation({
      mutationFn: () =>
        apiRequest(
          "delete",
          "/plans/{plan_id}/transactions/{tx_id}/transfer",
          path,
        ),
      onSuccess: saved,
    }),
    /** Null stops it. */
    setRepeat: useMutation({
      mutationFn: (repeat: RepeatPayload | null) => {
        const route = "/plans/{plan_id}/transactions/{tx_id}/repeat";
        return repeat
          ? apiRequest("put", route, { ...path, body: repeat })
          : apiRequest("delete", route, path);
      },
      onSuccess: saved,
    }),
    remove: useMutation({
      mutationFn: (stopRepeat: boolean) =>
        apiRequest("delete", "/plans/{plan_id}/transactions/{tx_id}", {
          params: { ...path.params, query: { stop_repeat: stopRepeat } },
        }),
      onSuccess: () => {
        // Not refreshed with the rest: it's gone, and would only come back 404.
        queryClient.removeQueries({ queryKey: oneQuery(planId, id).queryKey });
        void refreshTransactions(queryClient);
      },
    }),
  };
}
