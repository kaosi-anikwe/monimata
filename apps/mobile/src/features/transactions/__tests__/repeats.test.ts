// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { nextDue, repeatLabel } from "../repeats";

describe("When the next one is due", () => {
  test.each([
    ["daily", "2026-12-23", "2026-12-24"],
    ["weekly", "2026-12-23", "2026-12-30"],
    ["biweekly", "2026-12-23", "2027-01-06"],
    ["monthly", "2026-12-31", "2027-01-31"],
    ["yearly", "2026-12-23", "2027-12-23"],
  ] as const)("%s from %s", (frequency, day, due) => {
    expect(nextDue(frequency, day, "2026-12-23")).toBe(due);
  });

  test("skips days already past, but not today", () => {
    expect(nextDue("weekly", "2026-12-02", "2026-12-23")).toBe("2026-12-23");
    expect(nextDue("monthly", "2026-10-31", "2026-11-01")).toBe("2026-11-30");
  });
});

test("says how often, and until when", () => {
  expect(repeatLabel(null)).toBe("Never");
  expect(repeatLabel({ frequency: "biweekly" })).toBe("Every 2 weeks");
  expect(repeatLabel({ frequency: "monthly", ends_on: "2030-01-05" })).toBe(
    "Every month until 5 January 2030",
  );
});
