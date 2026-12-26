// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The plan the app shows (its id is in the session), and what every screen
 * needs from it: its currency, to show amounts (ADR 0006).
 */
import { useQuery } from "@tanstack/react-query";

import { apiQuery } from "../api/client";
import { useSession } from "../auth/session";
import { DEFAULT_CURRENCY } from "../money/currencies";

export function planQuery(planId: string) {
  return apiQuery("/plans/{plan_id}", {
    params: { path: { plan_id: planId } },
  });
}

/** The current plan, from the cache first. */
export function useCurrentPlan() {
  const planId = useSession((state) => state.planId);
  return useQuery({
    ...planQuery(planId ?? ""),
    enabled: planId !== null,
  });
}

/**
 * The current plan's currency. Until the plan has loaded (only on its very
 * first open: it's cached after), naira, the default every plan starts in.
 */
export function usePlanCurrency(): string {
  return useCurrentPlan().data?.currency ?? DEFAULT_CURRENCY;
}
