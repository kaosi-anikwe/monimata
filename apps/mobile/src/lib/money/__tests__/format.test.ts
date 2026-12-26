// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { CURRENCIES, currency, currencyLabel, flag } from "../currencies";
import {
  formatMoney,
  groupDigits,
  hiddenMoney,
  parseAmount,
  shortMoney,
  spokenMoney,
  toMilliunits,
  typedAmount,
} from "../format";

test.each([
  [0, "NGN", {}, "₦0.00"],
  [18_450_500, "NGN", {}, "₦18,450.50"],
  [-2_400_000_000, "NGN", {}, "\u2212₦2,400,000.00"],
  [12_000_000, "NGN", { decimals: false }, "₦12,000"],
  [35_000_000, "NGN", { sign: "always" as const }, "+₦35,000.00"],
  [-50, "NGN", {}, "\u2212₦0.05"],
  [500_000, "JPY", {}, "¥500"],
  [1_250, "KWD", {}, "KWD 1.250"],
  [99_990, "USD", {}, "$99.99"],
  [5_000_000, "XOF", {}, "CFA5,000"],
  [12_345, "MAD", {}, "MAD 12.35"],
])("formatMoney(%p, %p, %p) is %p", (amount, code, options, expected) => {
  expect(formatMoney(amount, code, options)).toBe(expected);
});

test("spoken form reads the sign and the currency's name", () => {
  expect(spokenMoney(-18_450_500, "NGN")).toBe(
    "minus 18,450.50 Nigerian Naira",
  );
  expect(spokenMoney(1_000_000_000, "NGN")).toBe("1,000,000 Nigerian Naira");
  expect(spokenMoney(500_000, "JPY")).toBe("500 Japanese Yen");
});

test.each([
  [0, "0"],
  [750_000, "750"],
  [200_000_000, "200k"],
  [1_250_000_000, "1.25m"],
  [2_000_000_000_000, "2bn"],
  [-50_000_000, "\u221250k"],
])("shortMoney(%p) is %p", (amount, expected) => {
  expect(shortMoney(amount)).toBe(expected);
});

test("a hidden amount keeps only its currency", () => {
  expect(hiddenMoney("NGN")).toBe("₦••••••");
  expect(hiddenMoney("MAD")).toBe("MAD ••••••");
});

test("an amount is grouped as it's typed", () => {
  expect(groupDigits("12500")).toBe("12,500");
  expect(groupDigits("12,5000")).toBe("125,000");
  expect(groupDigits("1000.5")).toBe("1,000.5");
  expect(groupDigits(".5")).toBe("0.5");
  expect(groupDigits("007")).toBe("7");
  expect(groupDigits("1.2.3")).toBe("1.23");
  expect(typedAmount(-2_500_500)).toBe("2,500.5");
});

test("typed units become milliunits", () => {
  expect(toMilliunits(1234.56)).toBe(1_234_560);
  expect(toMilliunits(0.1 + 0.2)).toBe(300);
});

test("every currency has a flag and a label", () => {
  expect(CURRENCIES.length).toBeGreaterThan(150);
  expect(currencyLabel(currency("NGN"))).toBe("Nigerian Naira (₦ NGN)");
  expect(currencyLabel(currency("MAD"))).toBe("Moroccan Dirham (MAD)");
  expect(flag(currency("NGN"))).toBe("🇳🇬");
  expect(flag(currency("EUR"))).toBe("🇪🇺");
  for (const c of CURRENCIES) expect(flag(c)).not.toBe("🏳️");
});

test("an unknown code still formats", () => {
  expect(formatMoney(1_000, "ZZZ")).toBe("ZZZ 1.00");
});

describe("parseAmount", () => {
  test("reads what a person types, to the currency's coin", () => {
    expect(parseAmount("2500", "NGN")).toBe(2_500_000);
    expect(parseAmount("1,250.5", "NGN")).toBe(1_250_500);
    expect(parseAmount(" 12.05 ", "NGN")).toBe(12_050);
    expect(parseAmount(".5", "NGN")).toBe(500);
    expect(parseAmount("500", "JPY")).toBe(500_000);
  });

  test("refuses what isn't an amount", () => {
    for (const text of ["", ".", "12.345", "-5", "abc", "1.2.3"]) {
      expect(parseAmount(text, "NGN")).toBeNull();
    }
    expect(parseAmount("5.5", "JPY")).toBeNull();
  });
});
