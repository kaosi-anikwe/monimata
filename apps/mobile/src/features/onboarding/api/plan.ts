/**
 * The questionnaire's two calls: the starter plan its answers build (shown
 * before sign-up), and creating the plan once there's an account.
 */
import type { PlanTemplate } from "@monimata/shared-types";

import { apiRequest } from "@/lib/api/client";
import { choosePlan, findPlan } from "@/lib/auth/session";

import { answersForApi, type Answers } from "../questionnaire";

/** The categories these answers give. Needs no account. */
export function buildTemplate(answers: Answers): Promise<PlanTemplate> {
  const { goals, household, debts, transport, fun } = answersForApi(answers);
  return apiRequest("post", "/plan-templates", {
    body: { goals, household, debts, transport, fun },
  });
}

/**
 * Creates the signed-in user's plan from their answers and makes it the
 * current plan, which takes them into the app. If they already have one (an
 * earlier try got through before failing), that one is used instead.
 */
export async function createPlan(answers: Answers): Promise<void> {
  if (await findPlan()) return;
  const plan = await apiRequest("post", "/plans", {
    body: { onboarding: answersForApi(answers) },
  });
  choosePlan(plan.id);
}
