import type { Nudge } from "@monimata/shared-types";

/** A list row: a day's heading, or a nudge under it. */
export type ListItem =
  | { type: "day"; key: string; label: string }
  | { type: "nudge"; key: string; nudge: Nudge };

function startOfDay(date: Date): number {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  ).getTime();
}

/**
 * The heading for a day, on the phone's clock: Today, Yesterday, a weekday
 * within the week, then the date (with its year once it's another year's).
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

/** When it came: the time today and yesterday, else the date's own heading says the day. */
export function timeLabel(date: Date): string {
  return date.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

/** Newest-first nudges under a heading for each day. */
export function byDay(nudges: readonly Nudge[], now = new Date()): ListItem[] {
  const items: ListItem[] = [];
  let current: string | null = null;
  for (const nudge of nudges) {
    const date = new Date(nudge.created_at);
    const label = dayLabel(date, now);
    if (label !== current) {
      current = label;
      items.push({ type: "day", key: `day-${label}`, label });
    }
    items.push({ type: "nudge", key: nudge.id, nudge });
  }
  return items;
}
