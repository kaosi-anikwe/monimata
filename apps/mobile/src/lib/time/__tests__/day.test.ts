// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { dayLabel, groupByDay } from "../day";

const NOW = new Date(2026, 11, 21, 15, 0);

test("days read Today, Yesterday, a weekday, then a date", () => {
  expect(dayLabel(new Date(2026, 11, 21, 8), NOW)).toBe("Today");
  expect(dayLabel(new Date(2026, 11, 20, 23), NOW)).toBe("Yesterday");
  expect(dayLabel(new Date(2026, 11, 17), NOW)).toBe(
    new Date(2026, 11, 17).toLocaleDateString(undefined, { weekday: "long" }),
  );
  expect(dayLabel(new Date(2025, 0, 2), NOW)).toContain("2025");
});

test("groups newest-first items under their day", () => {
  const at = (d: number, h: number) => ({
    created_at: new Date(2026, 11, d, h).toISOString(),
  });
  const days = groupByDay([at(21, 14), at(21, 9), at(20, 18)], NOW);
  expect(days.map((d) => [d.label, d.items.length])).toEqual([
    ["Today", 2],
    ["Yesterday", 1],
  ]);
});
