// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Nudge } from "@monimata/shared-types";

import { dayLabel } from "@/lib/time/day";
import { positionOf, type ListPosition } from "@/ui";

export { dayLabel, timeLabel } from "@/lib/time/day";

/** A list row: a day's heading, or a nudge under it. */
export type ListItem =
  | { type: "day"; key: string; label: string }
  | { type: "nudge"; key: string; nudge: Nudge; position: ListPosition };

/** Newest-first nudges under a heading for each day. */
export function byDay(nudges: readonly Nudge[], now = new Date()): ListItem[] {
  const days: { label: string; nudges: Nudge[] }[] = [];
  for (const nudge of nudges) {
    const label = dayLabel(new Date(nudge.created_at), now);
    const last = days[days.length - 1];
    if (last?.label === label) last.nudges.push(nudge);
    else days.push({ label, nudges: [nudge] });
  }
  return days.flatMap(({ label, nudges: its }): ListItem[] => [
    { type: "day", key: `day-${label}`, label },
    ...its.map((nudge, i) => ({
      type: "nudge" as const,
      key: nudge.id,
      nudge,
      position: positionOf(i, its.length),
    })),
  ]);
}
