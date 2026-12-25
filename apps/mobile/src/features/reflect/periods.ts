import type { SpendingPeriod, SpendingReport } from "@monimata/shared-types";

import {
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

export type Shown = {
  period: SpendingPeriod;
  title: string;
  /** The months it covers. */
  first: Month;
  last: Month;
};

/** What a report shows for the chosen month, or for all of them together. */
export function shownOf(
  report: SpendingReport,
  chosen: Month | null,
  now?: Date,
): Shown {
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
