// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Formatting money (ADR 0006). The API sends every amount as integer
 * milliunits, thousandths of the plan's currency; the currency's decimals
 * decide what's shown: 1_234_560 NGN is "₦1,234.56", 500_000 JPY is "¥500".
 */
import { currency as currencyOf } from "./currencies";

export const MILLIUNITS = 1000;

const MINUS = "\u2212";

export type AmountSign = "negative" | "always";

export type FormatMoneyOptions = {
  /** Show the fraction (".00"). Defaults to true; headline balances drop it. */
  decimals?: boolean;
  /** `negative`: only "−". `always`: "+" on positive amounts too (inflows). */
  sign?: AmountSign;
};

function group(digits: number | string): string {
  return String(digits).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** What goes before the digits: "₦", or "MAD " without a symbol. */
function symbolOf(code: string): string {
  const c = currencyOf(code);
  return c.symbol === c.code ? `${c.code} ` : c.symbol;
}

/** Whole units and the fraction's digits, rounded to the currency's coin. */
function parts(amount: number, decimals: number, showFraction: boolean) {
  const abs = Math.abs(Math.round(amount));
  if (!showFraction || decimals === 0) {
    return { whole: Math.round(abs / MILLIUNITS), fraction: "" };
  }
  const minor = Math.round(abs / 10 ** (3 - decimals));
  const scale = 10 ** decimals;
  return {
    whole: Math.floor(minor / scale),
    fraction: `.${String(minor % scale).padStart(decimals, "0")}`,
  };
}

/** 1_845_000 NGN → "₦1,845.00"; -1_845_000 → "−₦1,845.00"; MAD → "MAD 12.00". */
export function formatMoney(
  amount: number,
  code: string,
  { decimals = true, sign = "negative" }: FormatMoneyOptions = {},
): string {
  const c = currencyOf(code);
  const { whole, fraction } = parts(amount, c.decimals, decimals);
  const prefix =
    amount < 0 ? MINUS : sign === "always" && amount > 0 ? "+" : "";
  return `${prefix}${symbolOf(code)}${group(whole)}${fraction}`;
}

/**
 * An amount as a chart's gridline says it, without its currency: 200_000_000
 * NGN is "200k", 1_250_000_000 is "1.25m".
 */
export function shortMoney(amount: number): string {
  const units = Math.abs(amount) / MILLIUNITS;
  const [size, letter] =
    units >= 1e9
      ? [1e9, "bn"]
      : units >= 1e6
        ? [1e6, "m"]
        : units >= 1e3
          ? [1e3, "k"]
          : [1, ""];
  return `${amount < 0 ? MINUS : ""}${Number((units / size).toFixed(2))}${letter}`;
}

/** Any amount while amounts are hidden: "₦••••••". */
export function hiddenMoney(code: string): string {
  return `${symbolOf(code)}••••••`;
}

/** Spoken form for screen readers: "minus 18,450.50 Nigerian Naira". */
export function spokenMoney(amount: number, code: string): string {
  const c = currencyOf(code);
  const { whole, fraction } = parts(amount, c.decimals, true);
  const shown = fraction.replace(/^\.0+$/, "");
  return `${amount < 0 ? "minus " : ""}${group(whole)}${shown} ${c.name}`;
}

/** Whole units typed by the user → milliunits. */
export function toMilliunits(units: number): number {
  return Math.round(units * MILLIUNITS);
}

/** Digits as they're typed, with thousands separated: "12500.5" → "12,500.5". */
export function groupDigits(text: string): string {
  const cleaned = text.replace(/[^\d.]/g, "");
  const [whole = "", ...rest] = cleaned.split(".");
  const grouped = group(whole.replace(/^0+(?=\d)/, ""));
  return rest.length > 0 ? `${grouped || "0"}.${rest.join("")}` : grouped;
}

/** Milliunits as a person would type them, without a sign: 2_500_500 → "2,500.5". */
export function typedAmount(amount: number): string {
  return groupDigits(String(Math.abs(amount) / MILLIUNITS));
}

/**
 * What the user typed ("1,250.5") → milliunits, to the currency's coin.
 * Null when it isn't an amount, or has more decimals than the currency.
 */
export function parseAmount(text: string, code: string): number | null {
  const cleaned = text.replace(/[,\s]/g, "");
  const { decimals } = currencyOf(code);
  const pattern =
    decimals === 0 ? /^\d+$/ : new RegExp(`^\\d*(\\.\\d{0,${decimals}})?$`);
  if (!cleaned || cleaned === "." || !pattern.test(cleaned)) return null;
  return toMilliunits(Number(cleaned));
}
