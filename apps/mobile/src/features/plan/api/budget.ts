import { useQuery } from "@tanstack/react-query";

import { apiQuery } from "@/lib/api/client";
import { useSession } from "@/lib/auth/session";

import type { Month } from "../month";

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
