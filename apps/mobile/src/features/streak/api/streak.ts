// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/** The user's Streak: the days in a row they reviewed, added or edited a transaction. */
import type { Streak } from "@monimata/shared-types";
import { useQuery, type QueryClient } from "@tanstack/react-query";

import { apiQuery } from "@/lib/api/client";

export const streakQuery = () => apiQuery("/streak", {});

export function useStreak() {
  return useQuery(streakQuery());
}

/**
 * How many days the Streak is, and whether today counts yet. What the phone
 * saved on an earlier day can't say that about today. Null without a Streak.
 */
export function useStreakToday(): { days: number; lit: boolean } | null {
  const { data, dataUpdatedAt } = useStreak();
  if (!data || data.days === 0) return null;
  const readToday =
    new Date(dataUpdatedAt).toDateString() === new Date().toDateString();
  return { days: data.days, lit: data.reviewed_today && readToday };
}

/** An answer or a change came back with the Streak it moved on. */
export function keepStreak(client: QueryClient, streak: Streak): void {
  client.setQueryData(streakQuery().queryKey, streak);
}
