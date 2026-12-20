/**
 * Where a signed-in user goes from onboarding (Q67, Q73):
 *
 * - without a trial or subscription: the paywall, which nothing gets past;
 * - with access and a plan: the app (the root layout opens it);
 * - with access and no plan: the questionnaire (or its preview, if they
 *   answered it on this phone), which creates the plan, then "Your plan is
 *   ready" to check its currency.
 */
import { errorMessage } from "@/lib/api/errors";
import { meQuery } from "@/lib/auth/gateway";
import {
  choosePlan,
  hasAccess,
  useSession,
  type SignInResult,
} from "@/lib/auth/session";
import { queryClient } from "@/lib/query/queryClient";

import { createPlan, existingPlanId } from "./api/plan";
import {
  setSaveError,
  setSignedInAs,
  showPaywall,
  showReady,
  startSignedIn,
  useOnboarding,
} from "./store";

/** Sends a signed-in user on from wherever they are in onboarding. */
export function continueSignedIn(): void {
  if (!hasAccess()) {
    showPaywall();
    return;
  }
  if (useSession.getState().planId) return;
  const { step, newPlanId } = useOnboarding.getState();
  if (step === "ready" && newPlanId) return;
  const me = queryClient.getQueryData(meQuery.queryKey);
  startSignedIn(me?.first_name ?? null);
  // A plan made on another phone, which this one hasn't heard of yet.
  void openExistingPlan();
}

async function openExistingPlan(): Promise<void> {
  try {
    const planId = await existingPlanId();
    const { step } = useOnboarding.getState();
    if (planId && !useSession.getState().planId && step !== "ready") {
      choosePlan(planId);
    }
  } catch {
    // Offline or refused: the questionnaire goes on, and creating the plan
    // finds it then.
  }
}

/** Q66: a sign-in went through. The next page says who's signed in. */
export function afterSignIn(result: Pick<SignInResult, "email">): void {
  setSignedInAs(result.email);
  // The confirmation is over: an account with a plan and access opens the
  // app now.
  useOnboarding.setState({ holding: false });
  continueSignedIn();
}

/**
 * The user has access now (a purchase or restore the hub has confirmed):
 * their plan, or a new one from their answers, or the questionnaire.
 */
export async function continueWithAccess(): Promise<void> {
  if (useSession.getState().planId) return;
  const { template, answers } = useOnboarding.getState();
  try {
    const planId = await existingPlanId();
    if (planId) {
      choosePlan(planId);
      return;
    }
    if (template) {
      showReady(await createPlan(answers));
      return;
    }
  } catch (error) {
    // The preview has "Looks good" to try again; the questionnaire creates
    // it at its end.
    if (template) setSaveError(errorMessage(error));
  }
  continueSignedIn();
}
