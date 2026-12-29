// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { BudgetCategory } from "@monimata/shared-types";

import { categoryLook, pillTone, targetShare } from "../status";

function category(figures: Partial<BudgetCategory>): BudgetCategory {
  const base = {
    id: "c",
    name: "Groceries",
    emoji: "🛒",
    sort_order: 0,
    is_hidden: false,
    carried_over: 0,
    assigned: 0,
    activity: 0,
    required_this_month: null,
    target_amount: null,
    target_frequency: null,
    target_behavior: null,
    target_date: null,
    ...figures,
  };
  const available =
    figures.available ?? base.carried_over + base.assigned + base.activity;
  // The API's parts for a category without a target.
  const funded = Math.max(0, base.carried_over + base.assigned);
  const spent = Math.min(Math.max(0, -base.activity), funded);
  return {
    ...base,
    available,
    progress: figures.progress ?? {
      spent,
      available: funded - spent,
      needed: 0,
      overspent: Math.max(0, -available),
    },
  };
}

test("overspent wins over everything else", () => {
  const look = categoryLook(
    category({
      assigned: 10_000,
      activity: -14_000,
      required_this_month: 5_000,
    }),
  );
  expect(look.state).toEqual({ kind: "overspent", amount: 4_000 });
  expect(look.tone).toBe("danger");
});

test("a target that still needs money says how much", () => {
  const look = categoryLook(
    category({
      assigned: 30_000,
      required_this_month: 10_000,
      progress: { spent: 0, available: 30_000, needed: 10_000, overspent: 0 },
    }),
  );
  expect(look.state).toEqual({ kind: "underfunded", amount: 10_000 });
  expect(look.ring).toBe(0.75);
  expect(look.tone).toBe("warning");
});

test("what repeats can need money without a target", () => {
  const look = categoryLook(
    category({
      required_this_month: 90_000,
      progress: { spent: 0, available: 0, needed: 90_000, overspent: 0 },
    }),
  );
  expect(look.state).toEqual({ kind: "underfunded", amount: 90_000 });
  expect(look.ring).toBe(0);
});

test("an overspent category's target says how much of it is there", () => {
  const share = (spent: number, needed: number, overspent: number) => {
    const look = categoryLook(
      category({
        available: -overspent,
        required_this_month: needed + overspent,
        progress: { spent, available: 0, needed, overspent },
      }),
    );
    expect(look.ring).toBe(1);
    return targetShare(look);
  };
  // Of ₦50: nothing assigned, then ₦10, then all of it.
  expect(share(0, 45_000, 5_000)).toBe(0);
  expect(share(10_000, 35_000, 5_000)).toBe(0.2);
  expect(share(50_000, 0, 5_000)).toBe(1);
  // Otherwise it's the ring.
  const met = categoryLook(
    category({ assigned: 40_000, required_this_month: 0 }),
  );
  expect(targetShare(met)).toBe(1);
});

test("a met target is funded", () => {
  const look = categoryLook(
    category({ assigned: 40_000, required_this_month: 0 }),
  );
  expect(look.state).toEqual({ kind: "funded" });
  expect(look.ring).toBe(1);
});

test("without a target: unassigned, ready, then spent", () => {
  expect(categoryLook(category({})).state).toEqual({ kind: "unassigned" });
  expect(categoryLook(category({ assigned: 45_000 })).state).toEqual({
    kind: "ready",
  });
  const spent = categoryLook(category({ assigned: 45_000, activity: -30_000 }));
  expect(spent.state).toEqual({ kind: "spent", amount: 30_000 });
  expect(spent.ring).toBeCloseTo(2 / 3);
});

test("fully spent without a target fills the ring", () => {
  const look = categoryLook(category({ assigned: 45_000, activity: -45_000 }));
  expect(look.ring).toBe(1);
});

test("the ring and the bar draw the API's parts", () => {
  const progress = { spent: 5_000, available: 15_000, needed: 0, overspent: 0 };
  const look = categoryLook(
    category({ assigned: 20_000, activity: -5_000, progress }),
  );
  expect(look.progress).toBe(progress);
  expect(look.ring).toBe(0.25);
});

describe("pillTone", () => {
  test("colours a pill as YNAB does", () => {
    const overspent = category({ assigned: 10_000, activity: -14_000 });
    expect(pillTone(overspent.available, overspent)).toBe("danger");
    const short = category({ assigned: 20_000, required_this_month: 15_000 });
    expect(pillTone(short.available, short)).toBe("warning");
    const funded = category({ assigned: 35_000, required_this_month: 0 });
    expect(pillTone(funded.available, funded)).toBe("positive");
    const plain = category({ assigned: 8_000 });
    expect(pillTone(plain.available, plain)).toBe("positive");
    const empty = category({ assigned: 5_000, activity: -5_000 });
    expect(pillTone(empty.available, empty)).toBe("neutral");
  });

  test("a figure rolling to funded passes red, then amber, then green", () => {
    // Covered and topped up to its 35,000 target.
    const funded = category({ assigned: 35_000, required_this_month: 0 });
    expect(
      [-4_000, 0, 20_000, 34_999, 35_000].map((v) => pillTone(v, funded)),
    ).toEqual(["danger", "warning", "warning", "warning", "positive"]);
  });
});
