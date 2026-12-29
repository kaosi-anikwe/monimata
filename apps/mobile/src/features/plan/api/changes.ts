// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type {
  AutoAssignStrategy,
  BudgetChange,
  BudgetChangePayload,
  BudgetMovesPage,
} from "@monimata/shared-types";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";

import { apiKey, apiQuery, apiRequest } from "@/lib/api/client";
import { useSession } from "@/lib/auth/session";
import { usePlanCurrency } from "@/lib/plan/currentPlan";

import type { Month } from "../month";
import { describeAutoAssign, describeChange } from "../moves";
import { recordChange, useUndoStack } from "../undo";

export type MovesFilter = "all" | "assigned" | "moved";

const PAGE_SIZE = 50;

/** Every Recent moves list's key starts here. */
const MOVES = ["budget-moves"] as const;
const movesKey = (planId: string, kind: MovesFilter, categoryId?: string) =>
  [...MOVES, planId, kind, categoryId ?? null] as const;

/** After money moves: the budget's figures and the history are stale. */
export function refreshBudget(queryClient: QueryClient): Promise<unknown> {
  return Promise.all([
    queryClient.invalidateQueries({
      queryKey: apiKey("/plans/{plan_id}/budget"),
    }),
    queryClient.invalidateQueries({ queryKey: MOVES }),
  ]);
}

function usePlanId(): string {
  return useSession((state) => state.planId) ?? "";
}

/**
 * Assign, move or cover, as one change. Once saved it goes on
 * the undo stack and the snackbar offers to undo it.
 */
export function useMakeChange() {
  const queryClient = useQueryClient();
  const planId = usePlanId();
  const currency = usePlanCurrency();
  return useMutation({
    mutationFn: (body: BudgetChangePayload) =>
      apiRequest("post", "/plans/{plan_id}/budget/changes", {
        params: { path: { plan_id: planId } },
        body,
      }),
    onSuccess: (change: BudgetChange) => {
      recordChange(planId, change.id, (hidden) =>
        describeChange(change, currency, hidden),
      );
      void refreshBudget(queryClient);
    },
  });
}

/**
 * What each way of auto-assigning would do to the month now. Asked for each
 * time the options open, since any transaction can change it.
 */
export function useAutoAssignOptions(month: Month) {
  const planId = usePlanId();
  return useQuery({
    ...apiQuery("/plans/{plan_id}/budget/auto-assign", {
      params: { path: { plan_id: planId }, query: { month } },
    }),
    enabled: planId !== "",
    staleTime: 0,
    gcTime: 0,
  });
}

/** Assigns the whole month in one of those ways, as one change. */
export function useAutoAssign(month: Month) {
  const queryClient = useQueryClient();
  const planId = usePlanId();
  const currency = usePlanCurrency();
  return useMutation({
    mutationFn: (strategy: AutoAssignStrategy) =>
      apiRequest("post", "/plans/{plan_id}/budget/auto-assign", {
        params: { path: { plan_id: planId }, query: { month, strategy } },
      }),
    onSuccess: (done) => {
      if (done.change_id) {
        recordChange(planId, done.change_id, (hidden) =>
          describeAutoAssign(
            done.total_assigned,
            done.assignments_made,
            currency,
            hidden,
          ),
        );
      }
      void refreshBudget(queryClient);
    },
  });
}

/** Undo the latest change of this session, or redo the latest undone one. */
export function useUndoRedo() {
  const queryClient = useQueryClient();
  const planId = usePlanId();
  // Select the stacks as they are (a filter in the selector would make a new
  // array on every read and render forever), then take this plan's.
  const done = useUndoStack((state) => state.done).filter(
    (e) => e.planId === planId,
  );
  const undone = useUndoStack((state) => state.undone).filter(
    (e) => e.planId === planId,
  );
  const step = useMutation({
    mutationFn: async (way: "undo" | "redo") => {
      const entry = (way === "undo" ? done : undone).at(-1);
      if (!entry) return;
      await apiRequest(
        "post",
        way === "undo"
          ? "/plans/{plan_id}/budget/changes/{change_id}/undo"
          : "/plans/{plan_id}/budget/changes/{change_id}/redo",
        { params: { path: { plan_id: planId, change_id: entry.changeId } } },
      );
      useUndoStack.getState().stepped(way, planId);
    },
    onSettled: () => refreshBudget(queryClient),
  });
  return {
    nextUndo: done.at(-1) ?? null,
    nextRedo: undone.at(-1) ?? null,
    undo: () => step.mutate("undo"),
    redo: () => step.mutate("redo"),
    busy: step.isPending,
  };
}

/** Recent moves, newest first, a page at a time. */
export function useMoves(kind: MovesFilter, categoryId?: string) {
  const planId = usePlanId();
  return useInfiniteQuery({
    queryKey: movesKey(planId, kind, categoryId),
    queryFn: ({ pageParam, signal }): Promise<BudgetMovesPage> =>
      apiRequest("get", "/plans/{plan_id}/budget/moves", {
        params: {
          path: { plan_id: planId },
          query: {
            kind,
            limit: PAGE_SIZE,
            ...(categoryId ? { category_id: categoryId } : {}),
            ...(pageParam ? { cursor: pageParam } : {}),
          },
        },
        signal,
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.next_cursor,
    enabled: planId !== "",
  });
}
