/** Reports, from the API: it adds the figures up, and the app only shows them. */
import type { SpendingBy } from "@monimata/shared-types";
import {
  keepPreviousData,
  useInfiniteQuery,
  useQuery,
} from "@tanstack/react-query";

import type { TransactionPages } from "@/features/transactions/api/transactions";
import { apiKey, apiQuery, apiRequest } from "@/lib/api/client";
import { useSession } from "@/lib/auth/session";

import { monthsIn, type Range } from "../periods";
import { isNarrowed, scopeQuery, type Scope } from "../scope";

const PAGE = 30;

function usePlanId(): string {
  return useSession((state) => state.planId) ?? "";
}

/** This month so far, for the Reflect tab. */
export function useOverview() {
  const planId = usePlanId();
  return useQuery({
    ...apiQuery("/plans/{plan_id}/reports/overview", {
      params: { path: { plan_id: planId } },
    }),
    enabled: planId !== "",
  });
}

/**
 * Spending in each month of a range, by category or merchant. Changing any of
 * it keeps the last report until the new one comes, so its bars can move
 * there; `data.by` says which one it is.
 */
export function useSpending(range: Range, scope: Scope, by: SpendingBy) {
  const planId = usePlanId();
  return useQuery({
    ...apiQuery("/plans/{plan_id}/reports/spending", {
      params: {
        path: { plan_id: planId },
        query: { months: monthsIn(range), by, ...scopeQuery(scope) },
      },
    }),
    enabled: planId !== "",
    placeholderData: keepPreviousData,
    // There's no end to the filters, so only the whole Plan's is saved.
    meta: { persist: !isNarrowed(scope) },
  });
}

/** The transactions behind a report's figure, newest first. */
export function useSpendingTransactions(
  scope: Scope,
  months: { first: string; last: string } | null,
): TransactionPages {
  const planId = usePlanId();
  const query = {
    first: months?.first ?? "",
    last: months?.last ?? "",
    limit: PAGE,
    ...scopeQuery(scope),
  };
  return useInfiniteQuery({
    queryKey: [
      ...apiKey("/plans/{plan_id}/reports/spending/transactions"),
      { planId, ...query },
    ],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) =>
      apiRequest("get", "/plans/{plan_id}/reports/spending/transactions", {
        params: {
          path: { plan_id: planId },
          query: { ...query, page: pageParam },
        },
        signal,
      }),
    getNextPageParam: (last) =>
      last.page * last.limit < last.total ? last.page + 1 : undefined,
    enabled: planId !== "" && months !== null,
    meta: { persist: false },
  });
}
