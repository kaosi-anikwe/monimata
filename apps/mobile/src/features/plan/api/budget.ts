import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import { apiQuery } from "@/lib/api/client";
import { useSession } from "@/lib/auth/session";

import { currentMonth, type Month } from "../month";

export function budgetQuery(planId: string, month: Month) {
  return apiQuery("/plans/{plan_id}/budget", {
    params: { path: { plan_id: planId }, query: { month } },
  });
}

/** One month of the current plan: its groups, categories and Ready to Assign. */
export function useBudget(month: Month) {
  const planId = useSession((state) => state.planId);
  return useQuery({
    ...budgetQuery(planId ?? "", month),
    enabled: planId !== null,
    // Moving between months keeps the last month on screen until the next
    // arrives, instead of flashing the loading state.
    placeholderData: (previous) => previous,
  });
}

/**
 * Every category's name by id, from this month's Plan: how other features
 * (an account's transactions) name a transaction's category.
 */
export function useCategoryNames(): Map<string, string> {
  const budget = useBudget(currentMonth());
  return useMemo(() => {
    const names = new Map<string, string>();
    for (const group of budget.data?.groups ?? []) {
      for (const category of group.categories) {
        names.set(category.id, category.name);
      }
    }
    return names;
  }, [budget.data]);
}

/**
 * Whether the Plan has an open account, for its "Start working with real
 * numbers" card. The same query as the Accounts tab's, so they share a cache.
 * Null until it's known.
 */
export function useHasOpenAccount(): boolean | null {
  const planId = useSession((state) => state.planId) ?? "";
  const accounts = useQuery({
    ...apiQuery("/plans/{plan_id}/accounts", {
      params: { path: { plan_id: planId } },
    }),
    enabled: planId !== "",
  });
  if (!accounts.data) return null;
  return accounts.data.some((a) => !a.closed_at);
}
