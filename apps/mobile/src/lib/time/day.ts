// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Day headings for lists by day (Nudges, Recent moves), on the phone's clock.
 */

function startOfDay(date: Date): number {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  ).getTime();
}

/**
 * The heading for a day: Today, Yesterday, a weekday within the week, then
 * the date (with its year once it's another year's).
 */
export function dayLabel(date: Date, now = new Date()): string {
  const days = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return date.toLocaleDateString(undefined, { weekday: "long" });
  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "long",
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
  });
}

/** The time of day, for a row under its day's heading. */
export function timeLabel(date: Date): string {
  return date.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

/** Newest-first items, cut into runs that share a day heading. */
export function groupByDay<T extends { created_at: string }>(
  items: readonly T[],
  now = new Date(),
): { label: string; items: T[] }[] {
  return groupByDate(items, (item) => item.created_at, now);
}

/** Like `groupByDay`, for items dated by another field (a transaction's date). */
export function groupByDate<T>(
  items: readonly T[],
  dateOf: (item: T) => string,
  now = new Date(),
): { label: string; items: T[] }[] {
  const days: { label: string; items: T[] }[] = [];
  for (const item of items) {
    const label = dayLabel(new Date(dateOf(item)), now);
    const last = days.at(-1);
    if (last?.label === label) last.items.push(item);
    else days.push({ label, items: [item] });
  }
  return days;
}

/** How long ago, briefly: "just now", "5 min ago", "2 h ago", then the day. */
export function agoLabel(date: Date, now = new Date()): string {
  const minutes = Math.floor((now.getTime() - date.getTime()) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return dayLabel(date, now);
}
