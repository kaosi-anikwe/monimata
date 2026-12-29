// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Changing the plan's categories and groups (7h): create, rename, hide,
 * delete (merging or moving what they hold), order, snooze
 *, and the plan's income sources. Each change takes effect at
 * once and refreshes the budget.
 */
import type {
  CategoryCreatePayload,
  CategoryGroupUpdatePayload,
  CategoryLayout,
  CategoryUpdatePayload,
  IncomePayload,
} from "@monimata/shared-types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { apiQuery, apiRequest } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import { refreshReports } from "@/lib/api/reports";
import { useSession } from "@/lib/auth/session";

import type { Month } from "../month";
import { refreshBudget } from "./changes";

function usePlanId(): string {
  return useSession((state) => state.planId) ?? "";
}

/** A mutation that refreshes the budget once it lands. */
function useBudgetMutation<T, R>(
  run: (planId: string, input: T) => Promise<R>,
) {
  const queryClient = useQueryClient();
  const planId = usePlanId();
  return useMutation({
    mutationFn: (input: T) => run(planId, input),
    onSuccess: () => {
      // They name the category, and list where a deleted one's spending went.
      void refreshReports(queryClient);
      return refreshBudget(queryClient);
    },
  });
}

const path = (planId: string) => ({ params: { path: { plan_id: planId } } });

export function useCreateCategory() {
  return useBudgetMutation((planId, body: CategoryCreatePayload) =>
    apiRequest("post", "/plans/{plan_id}/categories", {
      ...path(planId),
      body,
    }),
  );
}

export function useUpdateCategory() {
  return useBudgetMutation(
    (planId, { id, ...body }: CategoryUpdatePayload & { id: string }) =>
      apiRequest("patch", "/plans/{plan_id}/categories/{category_id}", {
        params: { path: { plan_id: planId, category_id: id } },
        body,
      }),
  );
}

/**
 * Delete a category. One that ever held money or transactions needs a
 * category to merge into: without `mergeInto` the API refuses with 409,
 * which `needsMerge` recognises.
 */
export function useDeleteCategory() {
  return useBudgetMutation(
    (planId, { id, mergeInto }: { id: string; mergeInto?: string }) =>
      apiRequest("delete", "/plans/{plan_id}/categories/{category_id}", {
        params: {
          path: { plan_id: planId, category_id: id },
          query: mergeInto ? { merge_into: mergeInto } : {},
        },
      }),
  );
}

export function useCreateGroup() {
  return useBudgetMutation((planId, name: string) =>
    apiRequest("post", "/plans/{plan_id}/category-groups", {
      ...path(planId),
      body: { name },
    }),
  );
}

export function useUpdateGroup() {
  return useBudgetMutation(
    (planId, { id, ...body }: CategoryGroupUpdatePayload & { id: string }) =>
      apiRequest("patch", "/plans/{plan_id}/category-groups/{group_id}", {
        params: { path: { plan_id: planId, group_id: id } },
        body,
      }),
  );
}

/** Delete a group; one with categories moves them to `moveTo` first. */
export function useDeleteGroup() {
  return useBudgetMutation(
    (planId, { id, moveTo }: { id: string; moveTo?: string }) =>
      apiRequest("delete", "/plans/{plan_id}/category-groups/{group_id}", {
        params: {
          path: { plan_id: planId, group_id: id },
          query: moveTo ? { move_to: moveTo } : {},
        },
      }),
  );
}

/** Every group and category in order, at once (Reorder). */
export function useSetOrder() {
  return useBudgetMutation((planId, body: CategoryLayout) =>
    apiRequest("put", "/plans/{plan_id}/categories/order", {
      ...path(planId),
      body,
    }),
  );
}

/** Snooze a category's target for a month, or wake it. */
export function useSnooze() {
  return useBudgetMutation(
    (
      planId,
      { id, month, snoozed }: { id: string; month: Month; snoozed: boolean },
    ) =>
      apiRequest(
        snoozed ? "put" : "delete",
        "/plans/{plan_id}/categories/{category_id}/snooze",
        {
          params: {
            path: { plan_id: planId, category_id: id },
            query: { month },
          },
        },
      ),
  );
}

/** The plan's income sources and their total, Monthly income. */
export function useIncome() {
  const planId = usePlanId();
  return useQuery({
    ...apiQuery("/plans/{plan_id}/income", path(planId)),
    enabled: planId !== "",
  });
}

export function useSetIncome() {
  const queryClient = useQueryClient();
  const planId = usePlanId();
  return useMutation({
    mutationFn: (body: IncomePayload) =>
      apiRequest("put", "/plans/{plan_id}/income", { ...path(planId), body }),
    onSuccess: (income) => {
      queryClient.setQueryData(
        apiQuery("/plans/{plan_id}/income", path(planId)).queryKey,
        income,
      );
      // What it leaves over comes with the budget.
      void refreshBudget(queryClient);
    },
  });
}

/** The API refused a delete because the category has history. */
export function needsMerge(error: unknown): boolean {
  return error instanceof ApiError && error.status === 409;
}
