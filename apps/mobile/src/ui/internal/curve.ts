// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

type Point = { x: number; y: number };

/**
 * An SVG path that curves through points going left to right. Between two of
 * them it stays between their heights (Steffen's monotone interpolation), so
 * it never shows a high or a low that isn't one of the points.
 */
export function curve(points: readonly Point[]): string {
  if (points.length === 0) return "";
  const steps = points.slice(1).map((point, i) => ({
    width: point.x - points[i].x,
    slope: (point.y - points[i].y) / (point.x - points[i].x),
  }));
  const slopes = points.map((_, i) => {
    const before = steps[i - 1];
    const after = steps[i];
    if (!before || !after) return null;
    // Flat at a high or a low.
    if (before.slope * after.slope <= 0) return 0;
    const between =
      (before.slope * after.width + after.slope * before.width) /
      (before.width + after.width);
    const least = Math.min(
      Math.abs(before.slope),
      Math.abs(after.slope),
      Math.abs(between) / 2,
    );
    return 2 * Math.sign(before.slope) * least;
  });
  const parts = steps.map(({ width, slope }, i) => {
    const from = points[i];
    const to = points[i + 1];
    // An end has a step on one side only, and follows from the other's slope.
    const start = slopes[i] ?? (3 * slope - (slopes[i + 1] ?? slope)) / 2;
    const end = slopes[i + 1] ?? (3 * slope - (slopes[i] ?? slope)) / 2;
    const third = width / 3;
    return `C${[
      from.x + third,
      from.y + third * start,
      to.x - third,
      to.y - third * end,
      to.x,
      to.y,
    ]
      .map(round)
      .join(" ")}`;
  });
  return `M${round(points[0].x)} ${round(points[0].y)}${parts.join("")}`;
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}
