/**
 * Where the user is in onboarding. The flow is one route with steps, so the
 * stage can carry the logo and coins across pages (docs/onboarding-motion.md).
 */
import { create } from "zustand";

import type { PoseName } from "./stage/poses";

export type Step =
  | "welcome"
  | "intro"
  | "signIn"
  | "forgotEmail"
  | "forgotCode"
  | "forgotPassword";

/** The stage pose each step shows. */
export const poseForStep: Record<Step, PoseName> = {
  welcome: "welcome",
  intro: "intro",
  signIn: "auth",
  forgotEmail: "auth",
  forgotCode: "auth",
  forgotPassword: "auth",
};

type OnboardingState = {
  step: Step;
  /** Steps behind the current one, for back. */
  history: Step[];
  /** 1 moving forward, -1 moving back: content enters from that side. */
  direction: 1 | -1;
  /** Password reset in progress. */
  reset: { email: string; token: string | null };
};

const initial: OnboardingState = {
  step: "welcome",
  history: [],
  direction: 1,
  reset: { email: "", token: null },
};

export const useOnboarding = create<OnboardingState>()(() => initial);

export function goTo(step: Step): void {
  const { step: current, history } = useOnboarding.getState();
  if (step === current) return;
  useOnboarding.setState({
    step,
    history: [...history, current],
    direction: 1,
  });
}

/** Steps back; false when already at the first step. */
export function goBack(): boolean {
  const { history } = useOnboarding.getState();
  const previous = history.at(-1);
  if (!previous) return false;
  useOnboarding.setState({
    step: previous,
    history: history.slice(0, -1),
    direction: -1,
  });
  return true;
}

/** Back to `step`, dropping everything after it (e.g. reset done → Sign in). */
export function returnTo(step: Step): void {
  const { history } = useOnboarding.getState();
  const index = history.lastIndexOf(step);
  useOnboarding.setState({
    step,
    history: index >= 0 ? history.slice(0, index) : [],
    direction: -1,
  });
}

export function setReset(reset: Partial<OnboardingState["reset"]>): void {
  useOnboarding.setState((state) => ({ reset: { ...state.reset, ...reset } }));
}

/** Start over at Welcome (after sign-out, or once signed in). */
export function resetOnboarding(): void {
  useOnboarding.setState(initial);
}
