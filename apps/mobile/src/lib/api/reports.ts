/**
 * The reports' queries, for whatever moves their figures: a transaction or its
 * category, an account coming or going, a category's name.
 */
import type { QueryClient } from "@tanstack/react-query";

import { apiKey } from "./client";

export const REPORTS = [
  apiKey("/plans/{plan_id}/reports/overview"),
  apiKey("/plans/{plan_id}/reports/spending"),
  apiKey("/plans/{plan_id}/reports/spending/transactions"),
] as const;

export function refreshReports(queryClient: QueryClient): Promise<unknown> {
  return Promise.all(
    REPORTS.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
  );
}
