// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Account } from "@monimata/shared-types";

import { netWorthOf, OTHERS, sliceOf, splitOf } from "../split";

let n = 0;
function account(balance: number, extra: Partial<Account> = {}): Account {
  n += 1;
  return {
    id: `a${n}`,
    name: `Account ${n}`,
    account_type: "savings",
    institution: "GTBank",
    currency: "NGN",
    balance,
    bank_difference: 0,
    start_date: "2026-12-01",
    exclude_from_net_worth: false,
    transaction_count: 0,
    created_at: "2026-12-01T00:00:00Z",
    ...extra,
  };
}

describe("splitOf", () => {
  it("has nothing to compare with one account", () => {
    expect(splitOf([account(5000)])).toBeNull();
    expect(splitOf([account(5000), account(0)])).toBeNull();
  });

  it("orders accounts largest first, by share", () => {
    const slices = splitOf([account(1000), account(3000)]);
    expect(slices?.map((s) => [s.amount, s.share])).toEqual([
      [3000, 0.75],
      [1000, 0.25],
    ]);
  });

  it("groups the rest as Others past four accounts", () => {
    const slices = splitOf([5, 4, 3, 2, 1, 1].map((b) => account(b * 1000)));
    expect(slices).toHaveLength(5);
    expect(slices?.[4]).toMatchObject({ key: OTHERS, amount: 2000 });
  });

  it("leaves out overdrawn, excluded and closed accounts", () => {
    const kept = [account(2000), account(1000)];
    const slices = splitOf([
      ...kept,
      account(-500),
      account(9000, { exclude_from_net_worth: true }),
      account(9000, { closed_at: "2026-12-02T00:00:00Z" }),
    ]);
    expect(slices?.map((s) => s.key)).toEqual(kept.map((a) => a.id));
  });

  it("points an account in Others at the Others segment", () => {
    const all = [5, 4, 3, 2, 1].map((b) => account(b * 1000));
    const slices = splitOf(all);
    expect(sliceOf(slices, all[4])?.key).toBe(OTHERS);
    expect(sliceOf(slices, account(-1))).toBeUndefined();
  });
});

describe("netWorthOf", () => {
  it("counts open accounts in net worth, overdrawn ones too", () => {
    expect(
      netWorthOf([
        account(5000),
        account(-1000),
        account(700, { exclude_from_net_worth: true }),
      ]),
    ).toBe(4000);
  });
});
