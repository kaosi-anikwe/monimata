// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The plans the user belongs to. The app shows one at a time (its id is in the
 * session); this is the others' names, for choosing one and for saying which
 * plan something is about.
 */
import type { PlanSummary } from "@monimata/shared-types";
import { useQuery } from "@tanstack/react-query";

import { apiQuery } from "../api/client";
import { useSession } from "../auth/session";

export const plansQuery = apiQuery("/plans");

/** Every plan the user belongs to, oldest first, from the cache first. */
export function usePlans() {
  const signedIn = useSession((state) => state.status === "signedIn");
  return useQuery({ ...plansQuery, enabled: signedIn });
}

const byId = (plans: PlanSummary[]) =>
  new Map(plans.map((plan) => [plan.id, plan.name]));
const NONE: ReadonlyMap<string, string> = new Map();

/**
 * Each plan's name by its id, for a list that mixes plans. Empty while the
 * user has only one, which needs no telling apart.
 */
export function usePlanNames(): ReadonlyMap<string, string> {
  const { data } = usePlans();
  return data && data.length > 1 ? byId(data) : NONE;
}
