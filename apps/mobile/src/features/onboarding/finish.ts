/**
 * What happens after a sign-in inside onboarding. A user with a plan leaves
 * for the app (the root layout sees the plan). One without a plan goes on to
 * the questionnaire, which ends by creating it.
 */
import { errorMessage } from "@/lib/api/errors";
import { meQuery } from "@/lib/auth/gateway";
import { useSession } from "@/lib/auth/session";
import { queryClient } from "@/lib/query/queryClient";

import { createPlan } from "./api/plan";
import { setSaveError, startSignedIn, useOnboarding } from "./store";

/** Signed in without a plan: on to the questionnaire, or back to the preview. */
export function continueSignedIn(): void {
  if (useSession.getState().planId) return;
  const me = queryClient.getQueryData(meQuery.queryKey);
  startSignedIn(me?.first_name ?? null);
}

/**
 * Signed up from the preview: create the plan from the answers. If that
 * fails, the new account lands on the preview with the reason, to try again.
 */
export async function saveNewPlan(): Promise<void> {
  if (useSession.getState().planId) return;
  try {
    await createPlan(useOnboarding.getState().answers);
  } catch (error) {
    setSaveError(errorMessage(error));
    continueSignedIn();
  }
}
