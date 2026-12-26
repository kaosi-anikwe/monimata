// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
  addMonths,
  currentMonth,
  longMonthLabel,
  monthName,
  parseMonth,
  shortMonthName,
  type Month,
} from "@/features/plan/month";

/** How far back a report's chart goes. */
export type Range = "6" | "12" | "all";

export const RANGES = [
  { value: "6", label: "6 months" },
  { value: "12", label: "1 year" },
  { value: "all", label: "All" },
] as const satisfies readonly { value: Range; label: string }[];

/** The range as the API takes it: every month when left out. */
export function monthsIn(range: Range): number | undefined {
  return range === "all" ? undefined : Number(range);
}

/** "26 Nov", from "2026-11-26". */
export function dayAndMonth(day: string): string {
  return `${Number(day.slice(8, 10))} ${shortMonthName(parseMonth(day).index)}`;
}

/** "November 2026", or "December so far" for this month. */
export function monthTitle(month: Month, now?: Date): string {
  return month === currentMonth(now)
    ? `${monthName(parseMonth(month).index)} so far`
    : longMonthLabel(month);
}

/** "July to December 2026", with both years when they differ. */
export function spanTitle(first: Month, last: Month, now?: Date): string {
  if (first >= last) return monthTitle(last, now);
  const from = parseMonth(first);
  return from.year === parseMonth(last).year
    ? `${monthName(from.index)} to ${longMonthLabel(last)}`
    : `${longMonthLabel(first)} to ${longMonthLabel(last)}`;
}

/** "Now", or "End of November 2026", for what's true at one moment. */
export function momentTitle(month: Month, now?: Date): string {
  return month === currentMonth(now)
    ? "Now"
    : `End of ${longMonthLabel(month)}`;
}

/** "Oct": the month before, for what a figure changed since. */
export function monthBefore(month: Month): string {
  return shortMonthName(parseMonth(addMonths(month, -1)).index);
}

type Period = { month: string | null };

/** A report that adds its months up. */
type Report<P extends Period> = {
  months: readonly P[];
  whole: P;
  first_month: string | null;
};

export type Shown<P extends Period> = {
  period: P;
  title: string;
  /** The months it covers. */
  first: Month;
  last: Month;
};

/** What a report shows for the chosen month, or for all of them together. */
export function shownOf<P extends Period>(
  report: Report<P>,
  chosen: Month | null,
  now?: Date,
): Shown<P> {
  const month = report.months.find((m) => m.month === chosen);
  if (month?.month) {
    return {
      period: month,
      title: monthTitle(month.month, now),
      first: month.month,
      last: month.month,
    };
  }
  const last = report.months.at(-1)?.month ?? currentMonth(now);
  const start = report.months[0]?.month ?? last;
  // Nothing is known before the first transaction, whatever the chart shows.
  const known = report.first_month ?? last;
  const first = known > start ? known : start;
  return {
    period: report.whole,
    title: spanTitle(first, last, now),
    first,
    last,
  };
}

/** A bar's name under a chart, with the year where one starts. */
export function columnOf(month: Month) {
  const { year, index } = parseMonth(month);
  return {
    key: month,
    label: shortMonthName(index),
    sublabel: index === 0 ? String(year) : undefined,
  };
}
