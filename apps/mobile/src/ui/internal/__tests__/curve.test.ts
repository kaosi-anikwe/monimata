// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { curve } from "../curve";

/** Heights along a path, a few in each of its parts. */
function heights(path: string): number[][] {
  const [start, ...parts] = path.slice(1).split("C");
  let from = Number(start.split(" ")[1]);
  return parts.map((part) => {
    const [, a, , b, , to] = part.split(" ").map(Number);
    const p = from;
    from = to;
    return [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1].map(
      (t) =>
        p * (1 - t) ** 3 +
        3 * a * t * (1 - t) ** 2 +
        3 * b * t ** 2 * (1 - t) +
        to * t ** 3,
    );
  });
}

test("passes through every point and never beyond the two it's between", () => {
  const ys = [100, 98, 102, 101, 20, 20, 150, 149];
  const path = curve(ys.map((y, i) => ({ x: i * 50, y })));
  const parts = heights(path);
  expect(parts).toHaveLength(ys.length - 1);
  parts.forEach((part, i) => {
    expect(part[0]).toBeCloseTo(ys[i]);
    expect(part.at(-1)).toBeCloseTo(ys[i + 1]);
    for (const y of part) {
      expect(y).toBeGreaterThanOrEqual(Math.min(ys[i], ys[i + 1]) - 0.01);
      expect(y).toBeLessThanOrEqual(Math.max(ys[i], ys[i + 1]) + 0.01);
    }
  });
});

test("is straight between two points, and only starts at one", () => {
  expect(
    curve([
      { x: 0, y: 0 },
      { x: 30, y: 60 },
    ]),
  ).toBe("M0 0C10 20 20 40 30 60");
  expect(curve([{ x: 5, y: 7 }])).toBe("M5 7");
  expect(curve([])).toBe("");
});
