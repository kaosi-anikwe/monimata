/** The user's Streak: the days in a row they kept up with Review. */
import type { Streak } from "@monimata/shared-types";
import { useQuery, type QueryClient } from "@tanstack/react-query";

import { apiQuery } from "@/lib/api/client";

const streakQuery = () => apiQuery("/streak", {});

export function useStreak() {
  return useQuery(streakQuery());
}

/** An answer in Review came back with the Streak it moved on. */
export function keepStreak(client: QueryClient, streak: Streak): void {
  client.setQueryData(streakQuery().queryKey, streak);
}
