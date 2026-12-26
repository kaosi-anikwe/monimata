// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
  addMonths,
  currentMonth,
  longMonthLabel,
  monthOf,
  openMonths,
  shortMonthLabel,
} from "../month";

test("this month follows Lagos, an hour ahead of UTC", () => {
  expect(currentMonth(new Date("2026-12-31T22:59:00Z"))).toBe("2026-12");
  expect(currentMonth(new Date("2026-12-31T23:00:00Z"))).toBe("2027-01");
  expect(monthOf("2026-04-30T23:30:00Z")).toBe("2026-05");
});

test("adds months across years, both ways", () => {
  expect(addMonths("2026-12", 1)).toBe("2027-01");
  expect(addMonths("2026-01", -1)).toBe("2025-12");
  expect(addMonths("2026-05", 12)).toBe("2027-05");
});

test("labels", () => {
  expect(shortMonthLabel("2026-12")).toBe("Dec 2026");
  expect(longMonthLabel("2026-01")).toBe("January 2026");
});

test("the Plan opens from the plan's first month to a year ahead", () => {
  const now = new Date("2026-12-21T10:00:00Z");
  expect(openMonths("2026-08-03T09:00:00Z", now)).toEqual({
    first: "2026-08",
    last: "2027-12",
  });
  // Before the plan has loaded, from this month.
  expect(openMonths(undefined, now)).toEqual({
    first: "2026-12",
    last: "2027-12",
  });
});
