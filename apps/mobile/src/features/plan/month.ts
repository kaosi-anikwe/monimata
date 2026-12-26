// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Plan months ("YYYY-MM", as the API names them). Days and months follow
 * Africa/Lagos, like the API: Lagos is UTC+1 all year, with no
 * daylight saving, so its wall clock is UTC plus an hour.
 */
export type Month = string;

const LAGOS_OFFSET_MS = 60 * 60 * 1000;

const SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const LONG = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

/** The Lagos wall clock at `at`, read through the UTC getters. */
export function lagosClock(at: Date = new Date()): Date {
  return new Date(at.getTime() + LAGOS_OFFSET_MS);
}

export function toMonth(year: number, monthIndex: number): Month {
  const y = year + Math.floor(monthIndex / 12);
  const m = ((monthIndex % 12) + 12) % 12;
  return `${y}-${String(m + 1).padStart(2, "0")}`;
}

export function parseMonth(month: Month): { year: number; index: number } {
  return {
    year: Number(month.slice(0, 4)),
    index: Number(month.slice(5, 7)) - 1,
  };
}

/** This month in Lagos. */
export function currentMonth(at: Date = new Date()): Month {
  const clock = lagosClock(at);
  return toMonth(clock.getUTCFullYear(), clock.getUTCMonth());
}

/** The Lagos month an ISO 8601 timestamp falls in. */
export function monthOf(iso: string): Month {
  return currentMonth(new Date(iso));
}

export function addMonths(month: Month, count: number): Month {
  const { year, index } = parseMonth(month);
  return toMonth(year, index + count);
}

/** "Dec 2026". */
export function shortMonthLabel(month: Month): string {
  const { year, index } = parseMonth(month);
  return `${SHORT[index]} ${year}`;
}

/** "December 2026", for screen readers and the month picker. */
export function longMonthLabel(month: Month): string {
  const { year, index } = parseMonth(month);
  return `${LONG[index]} ${year}`;
}

export function shortMonthName(index: number): string {
  return SHORT[index] ?? "";
}

/** "December". */
export function monthName(index: number): string {
  return LONG[index] ?? "";
}

/**
 * The months the Plan opens: from the month the plan was created to
 * twelve months after this one.
 */
export function openMonths(
  planCreatedAt: string | undefined,
  now: Date = new Date(),
): { first: Month; last: Month } {
  const today = currentMonth(now);
  const created = planCreatedAt ? monthOf(planCreatedAt) : today;
  return {
    first: created < today ? created : today,
    last: addMonths(today, 12),
  };
}

/** A month's first and last days, "YYYY-MM-DD". */
export function daysOf(month: string): { from: string; to: string } {
  const { year, index } = parseMonth(month);
  const last = new Date(year, index + 1, 0).getDate();
  return { from: `${month}-01`, to: `${month}-${last}` };
}
