// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/** What each widget says. */
import { budget, category } from "@/test/budget";

import { viewsOf, type Facts } from "../views";

const facts = (more: Partial<Facts> = {}): Facts => ({
  state: "ready",
  currency: "NGN",
  month: "2026-12",
  budget: budget("2026-12"),
  priorityIds: ["rent", "eating-out"],
  toReview: 3,
  streak: { days: 12, lit: true, day: "2026-12-11" },
  categoryId: null,
  ...more,
});

describe("To review", () => {
  const says = (more: Partial<Facts>) => viewsOf(facts(more)).ToReview;

  test("how many wait, with the streak", () => {
    expect(says({})).toEqual({
      title: "To review",
      url: "monimata-mobile://review",
      headline: { text: "3", tone: "primary" },
      line: "transactions",
      streak: { text: "12-day streak", lit: true, day: "2026-12-11" },
    });
    expect(says({ toReview: 1 }).line).toBe("transaction");
  });

  test("nothing to review, and no streak", () => {
    const view = says({
      toReview: 0,
      streak: { days: 0, lit: false, day: "2026-12-11" },
    });
    expect(view.headline?.text).toBe("All done");
    expect(view.streak).toBeUndefined();
  });
});

describe("Ready to Assign", () => {
  const says = (more: Partial<Facts>) => viewsOf(facts(more)).Available;

  test("Ready to Assign, or the category the user chose", () => {
    expect(says({})).toMatchObject({
      title: "Ready to Assign",
      url: "monimata-mobile://",
      headline: { text: "₦12,000.00", tone: "primary" },
      month: "2026-12",
    });
    expect(says({ categoryId: "eating-out" })).toMatchObject({
      title: "🏠 Eating out",
      url: "monimata-mobile://category/eating-out",
      headline: { text: "−₦4,000.00", tone: "danger" },
      line: "Available",
    });
  });

  test("a category that was hidden or deleted gives way to it", () => {
    expect(says({ categoryId: "old" }).title).toBe("Ready to Assign");
    expect(says({ categoryId: "gone" }).title).toBe("Ready to Assign");
  });
});

test("Top priorities list what each has left", () => {
  const { TopPriorities } = viewsOf(facts());
  expect(TopPriorities.rows).toEqual([
    {
      id: "rent",
      name: "🏠 Rent",
      amount: "₦250,000.00",
      tone: "primary",
      url: "monimata-mobile://category/rent",
    },
    {
      id: "eating-out",
      name: "🏠 Eating out",
      amount: "−₦4,000.00",
      tone: "danger",
      url: "monimata-mobile://category/eating-out",
    },
  ]);
  expect(viewsOf(facts({ priorityIds: [] })).TopPriorities).toMatchObject({
    line: "Choose yours in the plan's Spotlight.",
  });
});

describe("Everyday Spendings", () => {
  test("where the money went, and what's left of it", () => {
    const month = budget("2026-12");
    month.groups[1]!.categories.push(
      category("fuel", "Fuel", {
        emoji: null,
        assigned: 10_000_000,
        activity: -2_500_000,
      }),
    );
    month.everyday = {
      category_ids: ["eating-out", "fuel"],
      available: 3_500_000,
    };
    const view = viewsOf(facts({ budget: month })).EverydaySpendings;
    expect(view.headline).toEqual({
      text: "₦3,500.00 available",
      tone: "primary",
    });
    expect(view.rows).toMatchObject([
      {
        name: "🏠 Eating out",
        amount: "₦14,000.00",
        tone: "warning",
        bar: { share: 1, color: "warning" },
      },
      {
        name: "Fuel",
        amount: "₦2,500.00",
        tone: "primary",
        bar: { share: 0.25, color: "lime" },
      },
    ]);
  });

  test("nothing spent", () => {
    const month = { ...budget("2026-12"), everyday: undefined };
    const view = viewsOf(facts({ budget: month })).EverydaySpendings;
    expect(view.line).toBe("Nothing spent yet this month.");
    expect(view.rows).toBeUndefined();
  });
});

test("without a plan to show, they say why and keep no figures", () => {
  for (const [state, line] of [
    ["signedOut", "Open MoniMata to get started."],
    ["locked", "This plan is locked. Open MoniMata to see why."],
  ] as const) {
    const { QuickCapture, ...rest } = viewsOf(facts({ state }));
    for (const view of Object.values(rest)) {
      expect(view).toEqual({
        title: expect.any(String),
        url: "monimata-mobile://",
        line,
      });
    }
    expect(QuickCapture.actions).toHaveLength(2);
  }
  const unread = viewsOf(facts({ budget: undefined, toReview: undefined }));
  expect(unread.Available.line).toBe("Open MoniMata to see this.");
  expect(unread.ToReview.line).toBe("Open MoniMata to see this.");
});
