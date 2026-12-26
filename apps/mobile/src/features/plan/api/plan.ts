/**
 * The plan itself: making one, its name and currency, taking its transactions
 * out as a spreadsheet, starting it again, and deleting it.
 */
import type { Plan, PlanSummary } from "@monimata/shared-types";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import * as Sharing from "expo-sharing";
import { useEffect } from "react";

import { say } from "@/features/transactions/notice";
import { dropWaitingOf, sendWaiting } from "@/features/transactions/waiting";
import { apiKey, apiRequest } from "@/lib/api/client";
import { isApiError } from "@/lib/api/errors";
import { leavePlan, useSession } from "@/lib/auth/session";
import { planQuery, useCurrentPlan } from "@/lib/plan/currentPlan";
import { plansQuery } from "@/lib/plan/plans";

import { writeExport } from "../exports";
import { forgetChanges } from "../undo";

const inPlan = (planId: string) => ({ params: { path: { plan_id: planId } } });

/** Makes one more plan. Opening it is the caller's. */
export function useCreatePlan() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      name: string;
      currency: string;
      categories_from: string | null;
    }) => apiRequest("post", "/plans", { body }),
    onSuccess: (plan) => {
      queryClient.setQueryData<Plan>(planQuery(plan.id).queryKey, plan);
      queryClient.setQueryData<PlanSummary[]>(plansQuery.queryKey, (plans) =>
        plans ? [...plans, plan] : plans,
      );
      void queryClient.invalidateQueries({ queryKey: plansQuery.queryKey });
    },
  });
}

export function useUpdatePlan(planId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { name: string } | { currency: string }) =>
      apiRequest("patch", "/plans/{plan_id}", { ...inPlan(planId), body }),
    onSuccess: (plan) => {
      queryClient.setQueryData<Plan>(planQuery(planId).queryKey, plan);
      void queryClient.invalidateQueries({ queryKey: plansQuery.queryKey });
      // Its accounts are in its currency.
      void queryClient.invalidateQueries({
        queryKey: apiKey("/plans/{plan_id}/accounts"),
      });
    },
  });
}

/** Fetches the plan's transactions and opens the share sheet to keep them. */
export function useExportPlan(plan: Pick<Plan, "id" | "name">) {
  return useMutation({
    mutationFn: async () => {
      const csv = (await apiRequest("get", "/plans/{plan_id}/export", {
        ...inPlan(plan.id),
        parseAs: "text",
      })) as unknown as string;
      await Sharing.shareAsync(writeExport(plan.name, csv), {
        mimeType: "text/csv",
        dialogTitle: "Save your transactions",
        UTI: "public.comma-separated-values-text",
      });
    },
  });
}

/**
 * Starts the plan again from what its accounts hold, and goes to it. `close`
 * shuts the sheet that asked.
 */
export function useFreshStart(planId: string, close: () => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      // What was added offline is spent already, so it goes in first.
      await sendWaiting(queryClient);
      await apiRequest("post", "/plans/{plan_id}/fresh-start", inPlan(planId));
    },
    onSuccess: () => {
      forgetChanges(planId);
      void queryClient.invalidateQueries();
      close();
      router.dismissTo("/");
      say("Your plan starts fresh from today.");
    },
  });
}

async function leave(planId: string): Promise<void> {
  dropWaitingOf(planId);
  forgetChanges(planId);
  await leavePlan(planId);
}

/**
 * Deletes the plan, then shows another one or the questionnaire. `close` shuts
 * the sheet that asked, before the screen under it goes.
 */
export function useDeletePlan(planId: string, close: () => void) {
  return useMutation({
    mutationFn: () => apiRequest("delete", "/plans/{plan_id}", inPlan(planId)),
    onSuccess: async () => {
      close();
      await leave(planId);
      // Without another plan the app has already given way to onboarding.
      if (useSession.getState().planId) router.dismissTo("/");
    },
  });
}

/** Leaves the plan once the API says it's gone. Mount once, in the app. */
export function usePlanGone(): void {
  const planId = useSession((state) => state.planId);
  const { error } = useCurrentPlan();
  const gone = isApiError(error) && error.kind === "notFound";
  useEffect(() => {
    if (gone && planId) void leave(planId);
  }, [gone, planId]);
}
