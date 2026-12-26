// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { LeavingReason, Subscription } from "@/lib/auth/types";

export type ReasonChoice = LeavingReason | "unsaid";

/** Why someone might leave, in the hub's words and in ours. */
export const LEAVING_REASONS: readonly {
  value: ReasonChoice;
  label: string;
  short?: string;
}[] = [
  { value: "unsaid", label: "Rather not say" },
  { value: "not_using", label: "I don't use it" },
  { value: "hard_to_use", label: "It's hard to use" },
  {
    value: "not_working",
    label: "Something didn't work",
    short: "Didn't work",
  },
  { value: "too_expensive", label: "It costs too much" },
  { value: "privacy", label: "I'm worried about my data", short: "My data" },
  {
    value: "another_app",
    label: "I'm moving to another app",
    short: "Another app",
  },
  { value: "other", label: "Something else" },
];

export type Store = {
  name: string;
  /** Its page for cancelling. */
  url: string;
};

/** Who charges the user next, and when, if they don't cancel. */
export type NextCharge = Store & { says: string };

const STORES: Partial<Record<string, Store>> = {
  app_store: {
    name: "the App Store",
    url: "https://apps.apple.com/account/subscriptions",
  },
  play_store: {
    name: "Google Play",
    url: "https://play.google.com/store/account/subscriptions?package=ng.monimata",
  },
};

/**
 * What the store they subscribed in does next, whichever phone they're on: only
 * they can cancel there. Null when nothing renews.
 */
export function nextCharge(
  subscription: Subscription | undefined,
): NextCharge | null {
  if (!subscription?.will_renew || !subscription.store) return null;
  const store = STORES[subscription.store];
  if (!store) return null;
  const ends = new Date(subscription.access_until ?? 0);
  // Past, if the store's news of the renewal is still on its way.
  if (!(ends.getTime() > Date.now())) {
    return { ...store, says: `${store.name} goes on charging you` };
  }
  const day = ends.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  return {
    ...store,
    says:
      subscription.period_type === "trial"
        ? `${store.name} charges you when the trial ends, on ${day}`
        : `${store.name} charges you again on ${day}`,
  };
}
