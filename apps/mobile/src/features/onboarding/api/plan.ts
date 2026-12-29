// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The questionnaire's calls: the starter plan its answers build (shown
 * before sign-up), creating the plan once the trial has started, and saving
 * the currency picked on "Your plan is ready".
 */
import type { PlanTemplate } from "@monimata/shared-types";

import { apiRequest } from "@/lib/api/client";
import { choosePlan, firstPlan } from "@/lib/auth/session";
import { queryClient } from "@/lib/query/queryClient";
import { planQuery } from "@/lib/plan/currentPlan";

import { answersForApi, type Answers } from "../questionnaire";

/** The categories these answers give. Needs no account. */
export function buildTemplate(answers: Answers): Promise<PlanTemplate> {
  return apiRequest("post", "/plan-templates", {
    body: answersForApi(answers),
  });
}

/** The first of the user's plans, if they have one. Needs access. */
export async function existingPlanId(): Promise<string | null> {
  return firstPlan(await apiRequest("get", "/plans"));
}

/**
 * Creates the signed-in user's plan from their answers, without the categories
 * they turned off, and returns its id;
 * the app opens once Ready's "Start planning" chooses it. If they already
 * have one (an earlier try got through before failing), that one is used.
 */
export async function createPlan(
  answers: Answers,
  leftOut: readonly string[],
): Promise<string> {
  const existing = await existingPlanId();
  if (existing) return existing;
  const plan = await apiRequest("post", "/plans", {
    body: { onboarding: answersForApi(answers), leave_out: [...leftOut] },
  });
  return plan.id;
}

/**
 * "Start planning": saves the currency if the user changed it (the
 * amounts are relabelled, not converted), then opens the app on the plan.
 */
export async function startPlanning(
  planId: string,
  currency: string | null,
): Promise<void> {
  if (currency) {
    const plan = await apiRequest("patch", "/plans/{plan_id}", {
      params: { path: { plan_id: planId } },
      body: { currency },
    });
    queryClient.setQueryData(planQuery(planId).queryKey, plan);
  }
  choosePlan(planId);
}
