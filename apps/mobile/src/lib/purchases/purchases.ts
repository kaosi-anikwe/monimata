// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Subscriptions through RevenueCat: the plans on offer, buying
 * and restoring. RevenueCat knows the customer by the auth hub's user id, so
 * the hub (which RevenueCat tells about every change) and the app agree on
 * who paid. Access itself comes from the hub, never from this module: the
 * API checks the hub's record, so a purchase only counts once the hub has
 * seen it (`session.recheckAccess`).
 */
import { Platform } from "react-native";
import Purchases, {
  INTRO_ELIGIBILITY_STATUS,
  LOG_LEVEL,
  PURCHASES_ERROR_CODE,
  STORE_REPLACEMENT_MODE,
  type PurchasesOfferings,
  type PurchasesPackage,
  type PurchasesStoreProduct,
} from "react-native-purchases";

import { revenueCatApiKey } from "../config";

let configured = false;

/** Whether this build can sell subscriptions (it has a RevenueCat key). */
export function purchasesAvailable(): boolean {
  return Boolean(revenueCatApiKey);
}

function configure(): boolean {
  if (configured) return true;
  if (!revenueCatApiKey) return false;
  if (__DEV__) void Purchases.setLogLevel(LOG_LEVEL.WARN);
  Purchases.configure({ apiKey: revenueCatApiKey });
  configured = true;
  return true;
}

/** Tells RevenueCat who is signed in. Safe to call repeatedly. */
export async function identify(userId: string): Promise<void> {
  if (!configure()) return;
  try {
    await Purchases.logIn(userId);
  } catch {
    // Retried at the next sign-in or purchase; nothing depends on it now.
  }
}

/** Signed out: purchases belong to nobody until the next sign-in. */
export async function forget(): Promise<void> {
  if (!configured) return;
  try {
    if (!(await Purchases.isAnonymous())) await Purchases.logOut();
  } catch {
    // Already anonymous.
  }
}

export type Billing = "yearly" | "monthly";

export type PlanOption = {
  billing: Billing;
  pkg: PurchasesPackage;
  /** "₦45,000" from the store, in the user's store currency. */
  price: string;
  /** Yearly only: "₦3,750", the monthly equivalent. */
  perMonth: string | null;
  /** Length of the free trial in days, when the user can still have one. */
  trialDays: number | null;
};

/** How many days a trial that starts now lasts: a month has 28 to 31. */
function daysIn(unit: string, count: number): number {
  if (unit === "DAY") return count;
  if (unit === "WEEK") return count * 7;
  const months = unit === "MONTH" ? count : unit === "YEAR" ? count * 12 : 0;
  const now = new Date();
  const at = (month: number, day: number) =>
    Date.UTC(now.getFullYear(), now.getMonth() + month, day);
  // From the 31st, a month later is the next month's last day.
  const lastDay = new Date(at(months + 1, 0)).getUTCDate();
  const end = at(months, Math.min(now.getDate(), lastDay));
  return Math.round((end - at(0, now.getDate())) / 86_400_000);
}

/** The free trial's length on this product, if it has one. */
export function trialDays(product: PurchasesStoreProduct): number | null {
  // iOS (and the Test Store): an introductory price of 0.
  const intro = product.introPrice;
  if (intro && intro.price === 0) {
    return daysIn(intro.periodUnit, intro.periodNumberOfUnits) || null;
  }
  // Google Play: the default offer's free phase. Play only includes offers
  // the user is still eligible for.
  const free = product.defaultOption?.freePhase?.billingPeriod;
  if (free) return daysIn(free.unit, free.value) || null;
  return null;
}

/** The yearly and monthly packages, from the current offering or by name. */
function pick(
  offerings: PurchasesOfferings,
): Partial<Record<Billing, PurchasesPackage>> {
  const current = offerings.current;
  const byName = (name: string) =>
    offerings.all[name]?.availablePackages[0] ?? undefined;
  return {
    yearly: current?.annual ?? byName("yearly"),
    monthly: current?.monthly ?? byName("monthly"),
  };
}

/**
 * What the paywall offers: yearly first. On iOS, a trial the user has had
 * before isn't offered again.
 */
export async function loadPlanOptions(): Promise<PlanOption[]> {
  if (!configure()) return [];
  const packages = pick(await Purchases.getOfferings());
  const options: PlanOption[] = [];
  for (const billing of ["yearly", "monthly"] as const) {
    const pkg = packages[billing];
    if (!pkg) continue;
    options.push({
      billing,
      pkg,
      price: pkg.product.priceString,
      perMonth: billing === "yearly" ? pkg.product.pricePerMonthString : null,
      trialDays: trialDays(pkg.product),
    });
  }
  if (Platform.OS === "ios" && options.some((o) => o.trialDays)) {
    const ids = options.map((o) => o.pkg.product.identifier);
    const eligibility =
      await Purchases.checkTrialOrIntroductoryPriceEligibility(ids);
    for (const option of options) {
      const status = eligibility[option.pkg.product.identifier]?.status;
      if (
        status === INTRO_ELIGIBILITY_STATUS.INTRO_ELIGIBILITY_STATUS_INELIGIBLE
      ) {
        option.trialDays = null;
      }
    }
  }
  return options;
}

export class PurchaseCancelled extends Error {
  name = "PurchaseCancelled";
}

/**
 * Buys the plan. Throws PurchaseCancelled when the user backs out. With
 * `insteadOf`, the product they have on Google Play, it changes that one:
 * nothing is charged until the day it would have renewed, and a trial goes on.
 */
export async function buy(
  option: PlanOption,
  insteadOf?: string,
): Promise<void> {
  try {
    await Purchases.purchasePackage(
      option.pkg,
      null,
      insteadOf
        ? {
            // The subscription, without its base plan ("monimata:yearly").
            oldProductIdentifier: insteadOf.replace(/:.*/, ""),
            replacementMode: STORE_REPLACEMENT_MODE.WITHOUT_PRORATION,
          }
        : null,
    );
  } catch (error) {
    const e = error as { userCancelled?: boolean; code?: string };
    if (
      e.userCancelled ||
      e.code === PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR
    ) {
      throw new PurchaseCancelled();
    }
    throw error;
  }
}

/** Finds purchases made on this store account (another phone, a reinstall). */
export async function restore(): Promise<void> {
  if (!configure()) return;
  await Purchases.restorePurchases();
}

/** A store error, worded for the user. */
export function purchaseErrorMessage(error: unknown): string {
  const code = (error as { code?: string } | null)?.code;
  switch (code) {
    case PURCHASES_ERROR_CODE.NETWORK_ERROR:
      return "No connection. Check your internet and try again.";
    case PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR:
      return "Your payment is pending. You'll get access once the store confirms it.";
    case PURCHASES_ERROR_CODE.PRODUCT_ALREADY_PURCHASED_ERROR:
      return "You already have this subscription. Tap Restore purchase.";
    case PURCHASES_ERROR_CODE.STORE_PROBLEM_ERROR:
      return "The store had a problem. Try again in a moment.";
    default:
      return "Couldn't complete the purchase. Try again.";
  }
}
