import { CURRENCIES, currency, currencyLabel, flag } from "../currencies";
import { formatMoney, spokenMoney, toMilliunits } from "../format";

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
