import type { SpendingReport, SpendingRow } from "@monimata/shared-types";

import { dayAndMonth, monthTitle, shownOf, spanTitle } from "../periods";
import { EVERYTHING, describeScope, isNarrowed, scopeQuery } from "../scope";
import { percent, slicesOf } from "../slices";
import { paramsOf, subjectOf } from "../subject";

const now = new Date("2026-12-26T12:00:00Z");

test("periods are named in full, and this month as unfinished", () => {
  expect(dayAndMonth("2026-11-06")).toBe("6 Nov");
  expect(monthTitle("2026-12", now)).toBe("December so far");
  expect(monthTitle("2026-11", now)).toBe("November 2026");
  expect(spanTitle("2026-07", "2026-12", now)).toBe("July to December 2026");
  expect(spanTitle("2025-11", "2026-12", now)).toBe(
    "November 2025 to December 2026",
  );
  expect(spanTitle("2026-12", "2026-12", now)).toBe("December so far");
});

const report: SpendingReport = {
  by: "category",
  months: ["2026-10", "2026-11", "2026-12"].map((month, i) => ({
    month,
    spent: i * 100,
    rows: [],
    rest: null,
  })),
  whole: { month: null, spent: 300, rows: [], rest: null },
  first_month: "2026-11",
  average: null,
};

test("a report shows the chosen month, or every month it knows of", () => {
  expect(shownOf(report, "2026-11", now)).toMatchObject({
    period: { spent: 100 },
    title: "November 2026",
    first: "2026-11",
    last: "2026-11",
  });
  // October is only there to fill the chart.
  expect(shownOf(report, null, now)).toMatchObject({
    period: { spent: 300 },
    title: "November to December 2026",
    first: "2026-11",
    last: "2026-12",
  });
  // A shorter range no longer has the chosen month.
  expect(shownOf(report, "2026-03", now).period.month).toBeNull();
});

test("a filter is sent and described by what it keeps", () => {
  expect(isNarrowed(EVERYTHING)).toBe(false);
  expect(scopeQuery(EVERYTHING)).toEqual({});
  const scope = {
    accountIds: ["gt"],
    categoryIds: ["rent"],
    uncategorised: true,
  };
  expect(isNarrowed(scope)).toBe(true);
  expect(scopeQuery(scope)).toEqual({
    account_id: ["gt"],
    category_id: ["rent"],
    uncategorised: true,
  });
  const names = new Map([["rent", { name: "Rent" }]]);
  const accounts = new Map([["gt", "Savings"]]);
  expect(describeScope(scope, names, accounts)).toBe("2 categories · Savings");
  expect(
    describeScope({ ...EVERYTHING, categoryIds: ["rent"] }, names, accounts),
  ).toBe("Rent");
});

const row = (id: string | null, share: number): SpendingRow => ({
  category_id: id,
  merchant: null,
  name: id,
  emoji: null,
  spent: share * 1000,
  share,
  transactions: 1,
});

test("the bar has a part for each of the largest, and one for the rest", () => {
  const rows = [0.4, 0.2, 0.15, 0.1, 0.1, 0.05].map((s, i) => row(`c${i}`, s));
  expect(slicesOf(rows).map((s) => s.name)).toEqual([
    "c0",
    "c1",
    "c2",
    "c3",
    "2 others",
  ]);
  // The fifth has room for its own name.
  expect(slicesOf(rows.slice(0, 5)).at(-1)?.name).toBe("c4");
  // Refunds outdid what it spent, so it has no part.
  expect(slicesOf([row(null, 1), row("c1", 0)])).toEqual([
    { key: "none", name: "No category", share: 1 },
  ]);
  expect(percent(0.614)).toBe("61%");
  expect(percent(0.004)).toBe("Under 1%");
  expect(percent(0)).toBe("0%");
});

test("what a row opens survives being search params", () => {
  const subject = {
    name: "Corner & Shop/2",
    range: "12",
    month: null,
    scope: {
      accountIds: ["a", "b"],
      categoryIds: [],
      uncategorised: false,
      merchant: "corner & shop/2",
    },
  } as const;
  expect(subjectOf(paramsOf(subject))).toEqual(subject);
  // A link from outside may say anything.
  expect(subjectOf({ range: "99" })).toEqual({
    name: "Spending",
    range: "6",
    month: null,
    scope: { ...EVERYTHING, merchant: undefined },
  });
});
