// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The plans the paywall offers, from RevenueCat (prices are never
 * written in the app). Kept out of the persisted cache: they hold the
 * store's live package objects, and prices change.
 */
import {
  queryOptions,
  useQuery,
  type UseQueryResult,
} from "@tanstack/react-query";

import { subscriptionQuery } from "@/lib/auth/gateway";
import { hasOwnAccess, useSession } from "@/lib/auth/session";
import { usePlans } from "@/lib/plan/plans";
import {
  loadPlanOptions,
  purchasesAvailable,
  type PlanOption,
} from "@/lib/purchases/purchases";
import { queryClient } from "@/lib/query/queryClient";

export function planOptionsQuery(userId: string | null) {
  return queryOptions({
    queryKey: ["purchases", "options", userId],
    queryFn: loadPlanOptions,
    staleTime: 5 * 60 * 1000,
    meta: { persist: false },
  });
}

/** Whether they have a plan of their own, which took a trial or subscription. */
function useOwnsPlan(): boolean {
  return usePlans().data?.some((plan) => plan.role === "owner") ?? false;
}

/**
 * Whether the user has had a trial or subscription before: an end date the hub
 * remembers, or until it's heard from, a plan of their own. A plan someone
 * shares with them says nothing of it.
 */
export function useHadAccess(): boolean {
  const ownsPlan = useOwnsPlan();
  const { data } = useQuery(subscriptionQuery);
  return data ? Boolean(data.access_until) : ownsPlan;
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

/** Still on its first try: not one that has failed, or waits to be online. */
const loading = ({ isPending, failureCount, fetchStatus }: UseQueryResult) =>
  isPending && failureCount === 0 && fetchStatus !== "paused";

/**
 * Whether it's known what to offer this user. Until then the paywall shows no
 * offer, or a new account would see one without its trial first.
 */
export function useOfferKnown(): boolean {
  const ownsPlan = useOwnsPlan();
  const subscription = useQuery(subscriptionQuery);
  const options = usePlanOptions();
  return (
    ownsPlan ||
    !(loading(subscription) || (purchasesAvailable() && loading(options)))
  );
}

/** Loads what the paywall needs while the sign-in before it is confirming. */
export function loadOffer(): void {
  if (hasOwnAccess()) return;
  void queryClient.prefetchQuery(subscriptionQuery);
  if (purchasesAvailable()) {
    void queryClient.prefetchQuery(
      planOptionsQuery(useSession.getState().userId),
    );
  }
}

/** "Save 17%": yearly against twelve months, when it's worth saying. */
export function yearlySaving(options: readonly PlanOption[]): number | null {
  const yearly = options.find((o) => o.billing === "yearly")?.pkg.product;
  const monthly = options.find((o) => o.billing === "monthly")?.pkg.product;
  if (!yearly || !monthly || monthly.price <= 0) return null;
  const saving = Math.floor((1 - yearly.price / (monthly.price * 12)) * 100);
  return saving >= 5 ? saving : null;
}
