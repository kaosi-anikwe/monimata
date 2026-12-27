// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Targets and Spotlight (7i): a category's target and the
 * member's Top Priorities. A target change refreshes the budget,
 * whose figures it moves.
 */
import type {
  CategoryTarget,
  CategoryTargetUpsert,
  TopPriorities,
} from "@monimata/shared-types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { apiQuery, apiRequest } from "@/lib/api/client";
import { useSession } from "@/lib/auth/session";

import { refreshBudget } from "./changes";

function usePlanId(): string {
  return useSession((state) => state.planId) ?? "";
}

const targetQuery = (planId: string, categoryId: string) =>
  apiQuery("/plans/{plan_id}/categories/{category_id}/target", {
    params: { path: { plan_id: planId, category_id: categoryId } },
  });

/** A category's target, or null without one. */
export function useTarget(categoryId: string) {
  const planId = usePlanId();
  return useQuery({
    ...targetQuery(planId, categoryId),
    enabled: planId !== "" && categoryId !== "",
  });
}

/** Sets a category's target, or removes it with `null`. */
export function useSetTarget(categoryId: string) {
  const queryClient = useQueryClient();
  const planId = usePlanId();
  const params = {
    params: { path: { plan_id: planId, category_id: categoryId } },
  };
  return useMutation({
    mutationFn: async (
      body: CategoryTargetUpsert | null,
    ): Promise<CategoryTarget | null> => {
      if (body === null) {
        await apiRequest(
          "delete",
          "/plans/{plan_id}/categories/{category_id}/target",
          params,
        );
        return null;
      }
      return apiRequest(
        "put",
        "/plans/{plan_id}/categories/{category_id}/target",
        { ...params, body },
      );
    },
    onSuccess: (target) => {
      queryClient.setQueryData(
        targetQuery(planId, categoryId).queryKey,
        target,
      );
      return refreshBudget(queryClient);
    },
  });
}

export const prioritiesQuery = (planId: string) =>
  apiQuery("/plans/{plan_id}/top-priorities", {
    params: { path: { plan_id: planId } },
  });

/** The member's Top Priorities, in the Plan's order; fetched while `enabled`. */
export function useTopPriorities(enabled = true) {
  const planId = usePlanId();
  return useQuery({
    ...prioritiesQuery(planId),
    enabled: enabled && planId !== "",
  });
}

export function useSetTopPriorities() {
  const queryClient = useQueryClient();
  const planId = usePlanId();
  return useMutation({
    mutationFn: (body: TopPriorities) =>
      apiRequest("put", "/plans/{plan_id}/top-priorities", {
        params: { path: { plan_id: planId } },
        body,
      }),
    onSuccess: (saved) =>
      queryClient.setQueryData(prioritiesQuery(planId).queryKey, saved),
  });
}
