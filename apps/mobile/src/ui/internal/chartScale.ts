// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

export type ChartScale = {
  /** The bottom and top of the chart. The top is on a gridline; below zero it
   * ends just past the lowest value, so a small dip takes little room. */
  min: number;
  max: number;
  /** Where the gridlines are, lowest first. Zero is always one. */
  ticks: number[];
};

/** Steps people count in, for each power of ten. */
const STEPS = [1, 2, 2.5, 5, 10];
/** Room under the lowest value, as a share of a step. */
const UNDER = 0.1;

/**
 * A scale that holds every value and zero, with about `lines` gridlines on
 * round figures. With nothing to show it's zero alone, along the bottom.
 */
export function chartScale(values: readonly number[], lines = 4): ChartScale {
  const low = Math.min(0, ...values);
  const high = Math.max(0, ...values);
  if (low === high) return { min: 0, max: 1, ticks: [0] };
  const rough = (high - low) / lines;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = STEPS.map((s) => s * power).find((s) => s >= rough) ?? rough;
  const first = Math.ceil(low / step);
  const last = Math.ceil(high / step);
  return {
    min:
      low === first * step
        ? low + 0
        : Math.max((first - 1) * step, low - UNDER * step),
    max: last * step,
    ticks: Array.from(
      { length: last - first + 1 },
      // Adding zero turns -0 into 0.
      (_, i) => (first + i) * step + 0,
    ),
  };
}
