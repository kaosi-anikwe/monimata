// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/** A Streak as the API sends it. */
import type { Streak, StreakWeekDay } from "@monimata/shared-types";

/** `kinds`: what each day of the week did, Monday first; today is Friday. */
export function streak(
  days: number,
  more: Partial<Streak> = {},
  kinds: readonly StreakWeekDay["kind"][] = [
    "reviewed",
    "quiet",
    "free",
    "reviewed",
    "reviewed",
  ],
): Streak {
  return {
    today: "2026-12-11",
    days,
    best: days,
    reviewed_today: kinds[4] === "reviewed",
    week: Array.from({ length: 7 }, (_, i) => ({
      day: `2026-12-${String(7 + i).padStart(2, "0")}`,
      kind: kinds[i] ?? null,
    })),
    ...more,
  };
}
