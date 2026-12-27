// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { PurchasesStoreProduct } from "react-native-purchases";

import { trialDays } from "../purchases";

const google = (unit: string, value: number) =>
  ({
    introPrice: null,
    defaultOption: { freePhase: { billingPeriod: { unit, value } } },
  }) as unknown as PurchasesStoreProduct;

afterEach(() => jest.useRealTimers());

test.each([
  ["2026-12-27", 31],
  ["2027-02-10", 28],
  ["2027-01-31", 28],
  ["2027-04-05", 30],
])("a month's trial from %s lasts %i days", (today, days) => {
  jest.useFakeTimers({ now: new Date(`${today}T12:00:00`) });
  expect(trialDays(google("MONTH", 1))).toBe(days);
});

test("a trial in days or weeks, and none", () => {
  expect(trialDays(google("DAY", 30))).toBe(30);
  expect(trialDays(google("WEEK", 2))).toBe(14);
  expect(
    trialDays({
      introPrice: null,
      defaultOption: null,
    } as unknown as PurchasesStoreProduct),
  ).toBeNull();
});
