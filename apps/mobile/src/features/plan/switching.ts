// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/** Opening another of the user's plans. */
import { say } from "@/features/transactions/notice";
import { choosePlan, useSession } from "@/lib/auth/session";
import { plansQuery } from "@/lib/plan/plans";
import { queryClient } from "@/lib/query/queryClient";

import { currentMonth } from "./month";
import { selectMonth } from "./store";

/**
 * Shows the plan from now on, on this month, and says so: a push or a nudge
 * can lead to another plan without the user having chosen it. Returns whether
 * the plan changed. The caller takes the user off screens about the last one.
 */
export function openPlan(
  planId: string | null | undefined,
  message?: string,
): boolean {
  if (!planId || planId === useSession.getState().planId) return false;
  choosePlan(planId);
  selectMonth(currentMonth());
  const name = queryClient
    .getQueryData(plansQuery.queryKey)
    ?.find((plan) => plan.id === planId)?.name;
  const said = message ?? (name && `Switched to ${name}`);
  if (said) say(said);
  return true;
}
