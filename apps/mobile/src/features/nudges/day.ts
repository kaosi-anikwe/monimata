import type { Nudge } from "@monimata/shared-types";

import { dayLabel } from "@/lib/time/day";

export { dayLabel, timeLabel } from "@/lib/time/day";

/** A list row: a day's heading, or a nudge under it. */
export type ListItem =
  | { type: "day"; key: string; label: string }
  | { type: "nudge"; key: string; nudge: Nudge };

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
