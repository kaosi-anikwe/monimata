/**
 * The plans the paywall offers, from RevenueCat (Q71: prices are never
 * written in the app). Kept out of the persisted cache: they hold the
 * store's live package objects, and prices change.
 */
import { queryOptions, useQuery } from "@tanstack/react-query";

import { subscriptionQuery } from "@/lib/auth/gateway";
import { useSession } from "@/lib/auth/session";
import {
  loadPlanOptions,
  purchasesAvailable,
  type PlanOption,
} from "@/lib/purchases/purchases";

export function planOptionsQuery(userId: string | null) {
  return queryOptions({
    queryKey: ["purchases", "options", userId],
    queryFn: loadPlanOptions,
    staleTime: 5 * 60 * 1000,
    meta: { persist: false },
  });
}

/**
 * Whether the user has had a trial or subscription before: a plan of their
 * own, or an end date the hub remembers. Their paywall is a lock screen.
 */
export function useHadAccess(): boolean {
  const hasPlan = useSession((state) => state.planId !== null);
  const subscription = useQuery(subscriptionQuery);
  return hasPlan || Boolean(subscription.data?.access_until);
}

/**
 * The plans on offer to this user. One free trial per MoniMata user: someone
 * who has had access is offered none, even when the store would give a new
 * store account (or the Test Store, which never forgets) another one.
 */
export function usePlanOptions() {
  const userId = useSession((state) => state.userId);
  const hadAccess = useHadAccess();
  return useQuery({
    ...planOptionsQuery(userId),
    enabled: purchasesAvailable(),
    select: (options) =>
      hadAccess
        ? options.map((option) => ({ ...option, trialDays: null }))
        : options,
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
