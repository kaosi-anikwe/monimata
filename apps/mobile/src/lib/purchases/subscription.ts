// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/** What the hub's record of a subscription means: which store it's in, and
 * whether it's paid by the month or the year. */
import { Linking } from "react-native";

import type { Subscription } from "../auth/types";
import type { Billing } from "./purchases";

export type Store = {
  name: string;
  /** Its page for cancelling, and for paying another way. */
  url: string;
};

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

/** Where they subscribed, whichever phone they're on now. */
export function storeOf(subscription: Subscription | undefined): Store | null {
  return STORES[subscription?.store ?? ""] ?? null;
}

/** Opens the store's page in its own app, where they're signed in. */
export function openStore(store: Store): void {
  void Linking.openURL(store.url).catch(() => {});
}

/** From the product's name ("monimata:yearly", "monimata_monthly"). */
export function billingOf(
  subscription: Subscription | undefined,
): Billing | null {
  const product = subscription?.product_id ?? "";
  if (/year|annual/.test(product)) return "yearly";
  return product.includes("month") ? "monthly" : null;
}

/** "27 January 2027". */
export function dayOf(date: Date): string {
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}
