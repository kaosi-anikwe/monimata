// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * A fake RevenueCat (react-native-purchases) for tests, registered in
 * jest.setup.js. It offers a yearly and a monthly plan with a 30-day trial,
 * as the real offerings do. A test decides what buying does with
 * `store.onPurchase` (usually: the hub hears of it, `hub.subscribe(userId)`).
 *
 * The state lives on globalThis, outside the module registry, so it outlives
 * `launchApp()` as the store outlives the app.
 */
type FakePackage = {
  identifier: string;
  packageType: "ANNUAL" | "MONTHLY";
  product: {
    identifier: string;
    priceString: string;
    pricePerMonthString: string | null;
    introPrice: {
      price: number;
      periodUnit: string;
      periodNumberOfUnits: number;
    } | null;
    defaultOption: null;
  };
};

export type FakeStore = {
  userId: string | null;
  /** What happens when the user completes a purchase. */
  onPurchase: (pkg: FakePackage) => void;
  /** Throw this from the next purchase (e.g. `{ userCancelled: true }`). */
  failNext: unknown;
  /** Whether the offerings load. */
  offline: boolean;
  /** Set to hold the offerings back until it resolves. */
  slow: Promise<void> | null;
  /** Whether the user can still have the trial. */
  trial: boolean;
  purchases: string[];
  /** The product the last purchase replaced. */
  replaced: string | null;
  restores: number;
};

const g = globalThis as unknown as { __purchases?: FakeStore };

export function resetStore(): FakeStore {
  g.__purchases = {
    userId: null,
    onPurchase: () => {},
    failNext: null,
    offline: false,
    slow: null,
    trial: true,
    purchases: [],
    replaced: null,
    restores: 0,
  };
  return g.__purchases;
}

export function store(): FakeStore {
  return g.__purchases ?? resetStore();
}

function pkg(
  type: "ANNUAL" | "MONTHLY",
  id: string,
  price: string,
  perMonth: string | null,
): FakePackage {
  return {
    identifier: type === "ANNUAL" ? "$rc_annual" : "$rc_monthly",
    packageType: type,
    product: {
      identifier: id,
      priceString: price,
      pricePerMonthString: perMonth,
      introPrice: store().trial
        ? { price: 0, periodUnit: "DAY", periodNumberOfUnits: 30 }
        : null,
      defaultOption: null,
    },
  };
}

export function purchasesMock() {
  const Purchases = {
    setLogLevel: async () => {},
    configure: () => {},
    logIn: async (userId: string) => {
      store().userId = userId;
      return { created: false };
    },
    logOut: async () => {
      store().userId = null;
    },
    isAnonymous: async () => store().userId === null,
    getOfferings: async () => {
      await store().slow;
      if (store().offline) throw { code: "10", message: "Network error" };
      const annual = pkg("ANNUAL", "monimata_yearly", "₦45,000", "₦3,750");
      const monthly = pkg("MONTHLY", "monimata_monthly", "₦4,500", null);
      const current = {
        identifier: "default",
        availablePackages: [annual, monthly],
        annual,
        monthly,
      };
      return { current, all: { default: current } };
    },
    checkTrialOrIntroductoryPriceEligibility: async (ids: string[]) =>
      Object.fromEntries(
        ids.map((id) => [id, { status: store().trial ? 2 : 1 }]),
      ),
    purchasePackage: async (
      p: FakePackage,
      _upgrade?: null,
      change?: { oldProductIdentifier: string } | null,
    ) => {
      const s = store();
      if (s.failNext) {
        const error = s.failNext;
        s.failNext = null;
        throw error;
      }
      s.purchases.push(p.product.identifier);
      s.replaced = change?.oldProductIdentifier ?? null;
      s.onPurchase(p);
      return {};
    },
    restorePurchases: async () => {
      store().restores += 1;
      return {};
    },
  };
  return {
    __esModule: true,
    default: Purchases,
    LOG_LEVEL: { WARN: "WARN" },
    STORE_REPLACEMENT_MODE: { WITHOUT_PRORATION: "WITHOUT_PRORATION" },
    INTRO_ELIGIBILITY_STATUS: {
      INTRO_ELIGIBILITY_STATUS_UNKNOWN: 0,
      INTRO_ELIGIBILITY_STATUS_INELIGIBLE: 1,
      INTRO_ELIGIBILITY_STATUS_ELIGIBLE: 2,
      INTRO_ELIGIBILITY_STATUS_NO_INTRO_OFFER_EXISTS: 3,
    },
    PURCHASES_ERROR_CODE: {
      PURCHASE_CANCELLED_ERROR: "1",
      STORE_PROBLEM_ERROR: "2",
      PRODUCT_ALREADY_PURCHASED_ERROR: "6",
      NETWORK_ERROR: "10",
      PAYMENT_PENDING_ERROR: "20",
    },
  };
}
