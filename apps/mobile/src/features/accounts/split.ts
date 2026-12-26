// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Account } from "@monimata/shared-types";

/** One segment of the net worth bar: an account, or "Others". */
export type Slice = {
  key: string;
  name: string;
  amount: number;
  /** Of the bar, 0–1. */
  share: number;
  /** Index into the chart series; "Others" takes the last (grey). */
  colour: number;
};

/** Accounts that get their own segment before the rest become "Others". */
export const OWN_SEGMENTS = 4;
export const OTHERS = "others";

/** Open accounts that count towards net worth. */
export function inNetWorth(accounts: readonly Account[]): Account[] {
  return accounts.filter((a) => !a.closed_at && !a.exclude_from_net_worth);
}

export function netWorthOf(accounts: readonly Account[]): number {
  return inNetWorth(accounts).reduce((sum, a) => sum + a.balance, 0);
}

/**
 * How net worth is spread across accounts, largest first, or null
 * when there's nothing to compare: fewer than two accounts holding money.
 * Overdrawn and excluded accounts aren't part of the bar.
 */
export function splitOf(accounts: readonly Account[]): Slice[] | null {
  const holding = inNetWorth(accounts)
    .filter((a) => a.balance > 0)
    .sort((a, b) => b.balance - a.balance);
  if (holding.length < 2) return null;
  const total = holding.reduce((sum, a) => sum + a.balance, 0);
  const own =
    holding.length > OWN_SEGMENTS ? holding.slice(0, OWN_SEGMENTS) : holding;
  const slices: Slice[] = own.map((a, i) => ({
    key: a.id,
    name: a.name,
    amount: a.balance,
    share: a.balance / total,
    colour: i,
  }));
  const rest = holding.slice(own.length);
  if (rest.length > 0) {
    const amount = rest.reduce((sum, a) => sum + a.balance, 0);
    slices.push({
      key: OTHERS,
      name: `${rest.length} others`,
      amount,
      share: amount / total,
      colour: OWN_SEGMENTS,
    });
  }
  return slices;
}

/** The segment an account's row points at, if it has one. */
export function sliceOf(
  slices: readonly Slice[] | null,
  account: Account,
): Slice | undefined {
  if (!slices) return undefined;
  return (
    slices.find((s) => s.key === account.id) ??
    (inNetWorth([account]).length > 0 && account.balance > 0
      ? slices.find((s) => s.key === OTHERS)
      : undefined)
  );
}
