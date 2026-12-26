// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Accounts (7j): the Plan's savings, current and cash accounts, the banks
 * MoniMata reads, and each account's transactions. A change to an account
 * can move Ready to Assign (a starting balance, a reconciliation, closing),
 * so it refreshes the budget too.
 */
import type {
  Account,
  AccountCreate,
  AccountUpdate,
  CloseAccountPayload,
} from "@monimata/shared-types";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";

import { apiKey, apiQuery, apiRequest } from "@/lib/api/client";
import { refreshReports } from "@/lib/api/reports";
import { useSession } from "@/lib/auth/session";

function usePlanId(): string {
  return useSession((state) => state.planId) ?? "";
}

const accountsQuery = (planId: string) =>
  apiQuery("/plans/{plan_id}/accounts", {
    params: { path: { plan_id: planId } },
  });

/** How often to look again while a statement is being read. */
const READING_POLL_MS = 3000;

/** Every account in the Plan, closed ones too, oldest first. */
export function useAccounts() {
  const planId = usePlanId();
  return useQuery({
    ...accountsQuery(planId),
    enabled: planId !== "",
    refetchInterval: ({ state }) =>
      state.data?.some((a) => a.statement_reading) ? READING_POLL_MS : false,
  });
}

/** One account, from the list. */
export function useAccount(id: string) {
  const accounts = useAccounts();
  return {
    ...accounts,
    account: accounts.data?.find((a) => a.id === id) ?? null,
  };
}

/** The banks MoniMata reads alerts from: the top of Add account. */
export function useSupportedBanks() {
  return useQuery({
    ...apiQuery("/accounts/supported-banks", {}),
    staleTime: 24 * 60 * 60 * 1000,
  });
}

/** Refreshes what an account change can move. */
function refresh(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({
      queryKey: apiKey("/plans/{plan_id}/accounts"),
    }),
    queryClient.invalidateQueries({
      queryKey: apiKey("/plans/{plan_id}/budget"),
    }),
    queryClient.invalidateQueries({
      queryKey: apiKey("/plans/{plan_id}/transactions"),
    }),
    refreshReports(queryClient),
    // Adding or reopening an account brings in alerts held for it.
    queryClient.invalidateQueries({ queryKey: apiKey("/alerts/held") }),
  ]);
}

/** Adds an account; resolves with it, already in the list. */
export function useCreateAccount() {
  const queryClient = useQueryClient();
  const planId = usePlanId();
  return useMutation({
    mutationFn: (body: AccountCreate): Promise<Account> =>
      apiRequest("post", "/plans/{plan_id}/accounts", {
        params: { path: { plan_id: planId } },
        body,
      }),
    onSuccess: (account) => {
      queryClient.setQueryData<Account[]>(
        accountsQuery(planId).queryKey,
        (list) => (list ? [...list, account] : list),
      );
      return refresh(queryClient);
    },
  });
}

/** Changes one account: edit, reconcile, close, reopen or delete. */
export function useAccountActions(id: string) {
  const queryClient = useQueryClient();
  const planId = usePlanId();
  const path = { params: { path: { plan_id: planId, account_id: id } } };
  const done = () => refresh(queryClient);
  return {
    update: useMutation({
      mutationFn: (body: AccountUpdate) =>
        apiRequest("patch", "/plans/{plan_id}/accounts/{account_id}", {
          ...path,
          body,
        }),
      onSuccess: done,
    }),
    reconcile: useMutation({
      mutationFn: (balance: number) =>
        apiRequest("post", "/plans/{plan_id}/accounts/{account_id}/reconcile", {
          ...path,
          body: { balance },
        }),
      onSuccess: done,
    }),
    close: useMutation({
      mutationFn: (body: CloseAccountPayload) =>
        apiRequest("post", "/plans/{plan_id}/accounts/{account_id}/close", {
          ...path,
          body,
        }),
      onSuccess: done,
    }),
    reopen: useMutation({
      mutationFn: () =>
        apiRequest(
          "post",
          "/plans/{plan_id}/accounts/{account_id}/reopen",
          path,
        ),
      onSuccess: done,
    }),
    remove: useMutation({
      mutationFn: () =>
        apiRequest("delete", "/plans/{plan_id}/accounts/{account_id}", path),
      onSuccess: done,
    }),
  };
}

/** Money in, money out, or both. */
export type Direction = "all" | "credit" | "debit";

const PAGE = 30;

/** An account's transactions, newest first, a page at a time. */
export function useAccountTransactions(
  accountId: string,
  direction: Direction,
  search: string,
) {
  const planId = usePlanId();
  const q = search.trim() || undefined;
  return useInfiniteQuery({
    queryKey: [
      ...apiKey("/plans/{plan_id}/transactions"),
      { planId, accountId, direction, q },
    ],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) =>
      apiRequest("get", "/plans/{plan_id}/transactions", {
        params: {
          path: { plan_id: planId },
          query: {
            account_id: accountId,
            type: direction,
            q,
            page: pageParam,
            limit: PAGE,
          },
        },
        signal,
      }),
    getNextPageParam: (last) =>
      last.page * last.limit < last.total ? last.page + 1 : undefined,
    enabled: planId !== "" && accountId !== "",
    placeholderData: (previous) => previous,
  });
}
