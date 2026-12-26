// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { CategoryTarget } from "@monimata/shared-types";

import { draftOf, targetCadence, upsertOf } from "../target";

function target(fields: Partial<CategoryTarget>): CategoryTarget {
  return {
    id: "t1",
    category_id: "rent",
    frequency: "monthly",
    behavior: "set_aside",
    target_amount: 250_000_000,
    day_of_week: null,
    day_of_month: null,
    target_date: null,
    repeats: false,
    reason: null,
    updated_at: "2026-12-01T00:00:00Z",
    ...fields,
  };
}

// A Tuesday.
const TODAY = new Date(2026, 11, 22);

test("a new target is monthly, set aside, with nothing filled in", () => {
  expect(draftOf(null)).toEqual({
    amount: null,
    repeat: "monthly",
    neededBy: null,
    reason: "",
    behavior: "set_aside",
  });
});

test("Needed by is the next day a target falls due", () => {
  // Friday is 4 in the API's week, which starts on Monday.
  expect(
    draftOf(target({ frequency: "weekly", day_of_week: 4 }), TODAY),
  ).toMatchObject({ repeat: "weekly", neededBy: "2026-12-25" });
  expect(draftOf(target({ day_of_month: 0 }), TODAY).neededBy).toBe(
    "2026-12-31",
  );
  expect(
    draftOf(target({ frequency: "custom", target_date: "2027-06-01" }), TODAY),
  ).toMatchObject({ repeat: "date", neededBy: "2027-06-01" });
});

test("a weekly or monthly target takes its day from Needed by", () => {
  const draft = { ...draftOf(null), amount: 5_000_000 };
  expect(
    upsertOf({ ...draft, repeat: "weekly", neededBy: "2026-12-25" }),
  ).toMatchObject({ frequency: "weekly", day_of_week: 4 });
  expect(
    upsertOf({ ...draft, neededBy: "2026-12-20", behavior: "refill" }),
  ).toMatchObject({
    frequency: "monthly",
    day_of_month: 20,
    behavior: "refill",
  });
  expect(upsertOf(draft)).toMatchObject({ day_of_month: null });
});

test("a target by a date counts what earlier months saved, and needs its date", () => {
  const draft = {
    ...draftOf(null),
    amount: 12_000_000,
    repeat: "date" as const,
    reason: "  Car loan ",
  };
  expect(upsertOf(draft)).toBeNull();
  expect(upsertOf({ ...draft, neededBy: "2027-03-20" })).toEqual({
    frequency: "custom",
    behavior: "refill",
    target_amount: 12_000_000,
    target_date: "2027-03-20",
    reason: "Car loan",
  });
});

test("can't save without an amount", () => {
  expect(upsertOf({ ...draftOf(null), amount: 0 })).toBeNull();
});

test("says when a target falls due", () => {
  expect(targetCadence({ frequency: "monthly", target_date: null })).toBe(
    "every month",
  );
  expect(
    targetCadence({ frequency: "custom", target_date: "2027-03-20" }),
  ).toBe("by 20 March 2027");
});
