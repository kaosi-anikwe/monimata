// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { CategoryTarget } from "@monimata/shared-types";

import {
  MONTH_DAYS,
  WEEKDAYS,
  draftOf,
  hasEnded,
  targetCadence,
  upsertOf,
} from "../target";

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

test("a new target is monthly, set aside, and needed by the last day", () => {
  expect(draftOf(null)).toEqual({
    amount: null,
    repeat: "monthly",
    weekday: 6,
    monthDay: 0,
    date: null,
    reason: "",
    behavior: "set_aside",
  });
});

test("the form opens on the day the target has", () => {
  // Friday is 4 in the API's week, which starts on Monday.
  expect(
    draftOf(target({ frequency: "weekly", day_of_week: 4 })),
  ).toMatchObject({ repeat: "weekly", weekday: 4 });
  expect(draftOf(target({ day_of_month: 20 })).monthDay).toBe(20);
  expect(
    draftOf(target({ frequency: "custom", target_date: "2027-06-01" })),
  ).toMatchObject({ repeat: "date", date: "2027-06-01" });
});

test("a target saved without a day is needed by the end of its week or month", () => {
  expect(draftOf(target({ frequency: "weekly" })).weekday).toBe(6);
  expect(draftOf(target({})).monthDay).toBe(0);
});

test("a weekly or monthly target saves its own day", () => {
  const draft = { ...draftOf(null), amount: 5_000_000, weekday: 0 };
  expect(upsertOf({ ...draft, repeat: "weekly" })).toMatchObject({
    frequency: "weekly",
    day_of_week: 0,
  });
  expect(
    upsertOf({ ...draft, monthDay: 20, behavior: "refill" }),
  ).toMatchObject({
    frequency: "monthly",
    day_of_month: 20,
    behavior: "refill",
  });
  expect(upsertOf(draft)).toMatchObject({ day_of_month: 0 });
});

test("days are Monday to Sunday, and the 1st to the last day", () => {
  expect(WEEKDAYS.map((d) => d.label)).toEqual([
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday",
  ]);
  const days = MONTH_DAYS.map((d) => d.label);
  expect(days).toHaveLength(32);
  expect(days.slice(0, 4)).toEqual(["1st", "2nd", "3rd", "4th"]);
  expect(days.slice(10, 13)).toEqual(["11th", "12th", "13th"]);
  expect(days.slice(20, 23)).toEqual(["21st", "22nd", "23rd"]);
  expect(days.slice(-2)).toEqual(["31st", "Last day"]);
});

test("a target by a date counts what earlier months saved, and needs its date", () => {
  const draft = {
    ...draftOf(null),
    amount: 12_000_000,
    repeat: "date" as const,
    reason: "  Car loan ",
  };
  expect(upsertOf(draft)).toBeNull();
  expect(upsertOf({ ...draft, date: "2027-03-20" })).toEqual({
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

test("only a target by a date ends, after its month", () => {
  const trip = { target_frequency: "custom", target_date: "2026-03-02" };
  expect(hasEnded(trip, "2026-03")).toBe(false);
  expect(hasEnded(trip, "2026-04")).toBe(true);
  expect(hasEnded({ ...trip, target_frequency: "yearly" }, "2026-04")).toBe(
    false,
  );
});
