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

export type Store = { name: string; url: string };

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
 * The store that goes on charging the user, whichever phone they're on: only
 * they can cancel there. Null when nothing renews.
 */
export function storeStillCharging(
  subscription: Subscription | undefined,
): Store | null {
  if (!subscription?.will_renew || !subscription.store) return null;
  return STORES[subscription.store] ?? null;
}
