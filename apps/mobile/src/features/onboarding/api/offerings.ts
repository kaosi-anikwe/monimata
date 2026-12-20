/**
 * The plans the paywall offers, from RevenueCat (Q71: prices are never
 * written in the app). Kept out of the persisted cache: they hold the
 * store's live package objects, and prices change.
 */
import { queryOptions } from "@tanstack/react-query";

import { loadPlanOptions, type PlanOption } from "@/lib/purchases/purchases";

export function planOptionsQuery(userId: string | null) {
  return queryOptions({
    queryKey: ["purchases", "options", userId],
    queryFn: loadPlanOptions,
    staleTime: 5 * 60 * 1000,
    meta: { persist: false },
  });
}

/** "Save 17%": yearly against twelve months, when it's worth saying. */
export function yearlySaving(options: readonly PlanOption[]): number | null {
  const yearly = options.find((o) => o.billing === "yearly")?.pkg.product;
  const monthly = options.find((o) => o.billing === "monthly")?.pkg.product;
  if (!yearly || !monthly || monthly.price <= 0) return null;
  const saving = Math.floor((1 - yearly.price / (monthly.price * 12)) * 100);
  return saving >= 5 ? saving : null;
}
