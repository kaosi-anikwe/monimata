// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Where the user is in onboarding. The flow is one route with steps, so the
 * stage can carry the logo and coins across pages (docs/onboarding-motion.md).
 *
 * The questionnaire's progress (step, answers, the template they built) is
 * kept on the device, so closing the app part way resumes where the user
 * left. It is erased once the plan is created or the user signs out.
 *
 * A new account goes Create account → paywall → "Your plan is ready" → app
 *: the plan is created only once the trial has started, and the
 * Ready page (which picks the plan's currency) can be resumed too.
 */
import type { PlanTemplate } from "@monimata/shared-types";
import { create } from "zustand";

import type { Billing } from "@/lib/purchases/purchases";
import { deviceStorage } from "@/lib/storage/storage";

import { noAnswers, type Answers } from "./questionnaire";
import type { PoseName } from "./stage/poses";

export type Step =
  | "welcome"
  | "intro"
  | "signIn"
  | "forgotEmail"
  | "forgotCode"
  | "forgotPassword"
  // The questionnaire, in the order it's asked.
  | "firstName"
  | "heardFrom"
  | "goals"
  | "socialProof"
  | "letsBuild"
  | "household"
  | "debts"
  | "transport"
  | "fun"
  | "building"
  | "preview"
  // Saving the plan to a new account.
  | "createAccount"
  | "verifyEmail"
  // Signed in.
  | "paywall"
  | "ready";

/** The stage pose each step shows. */
export const poseForStep: Record<Step, PoseName> = {
  welcome: "welcome",
  intro: "intro",
  signIn: "auth",
  forgotEmail: "auth",
  forgotCode: "auth",
  forgotPassword: "auth",
  firstName: "question",
  heardFrom: "question",
  goals: "question",
  socialProof: "question",
  letsBuild: "build",
  household: "question",
  debts: "question",
  transport: "question",
  fun: "question",
  building: "building",
  preview: "question",
  createAccount: "auth",
  verifyEmail: "auth",
  paywall: "question",
  ready: "question",
};

/**
 * How full the questionnaire's progress bar is on each step that shows it
 * (Figma's fills out of 256).
 */
export const progressForStep: Partial<Record<Step, number>> = {
  firstName: 0.12,
  heardFrom: 0.2,
  goals: 0.25,
  socialProof: 0.38,
  letsBuild: 0.38,
  household: 0.5,
  debts: 0.5,
  transport: 0.64,
  fun: 0.79,
  preview: 0.92,
};

/** Steps a signed-in user without a plan can be on: the questionnaire. */
const QUESTIONNAIRE: readonly Step[] = [
  "firstName",
  "heardFrom",
  "goals",
  "socialProof",
  "letsBuild",
  "household",
  "debts",
  "transport",
  "fun",
  "building",
  "preview",
];

/** Steps worth coming back to after the app was closed. */
const RESUMABLE: readonly Step[] = [...QUESTIONNAIRE, "createAccount", "ready"];

export function isQuestionnaireStep(step: Step): boolean {
  return QUESTIONNAIRE.includes(step);
}

type OnboardingState = {
  step: Step;
  /** Steps behind the current one, for back. */
  history: Step[];
  /** 1 moving forward, -1 moving back: content enters from that side. */
  direction: 1 | -1;
  /** Password reset in progress. */
  reset: { email: string; token: string | null };
  answers: Answers;
  /** The starter plan built from the answers; null until Building runs. */
  template: PlanTemplate | null;
  /** Names of the template's categories the user turned off on the preview. */
  leftOut: readonly string[];
  /**
   * The account waiting for its emailed code. The password stays in memory
   * only: it's needed again to resend the code.
   */
  signUp: { email: string; password: string };
  /** Why saving the plan failed, shown on the preview. */
  saveError: string | null;
  /** Which plan the paywall sells ("View all plans" changes it). */
  billing: Billing;
  /** The plan just created, shown on Ready until "Start planning". */
  newPlanId: string | null;
  /** The currency picked on Ready; null keeps the plan's own. */
  planCurrency: string | null;
  /** The address just signed in with, for the next page to confirm. */
  signedInAs: string | null;
  /**
   * A sign-in is confirming (its tick, or the existing-account sheet). The root layout
   * keeps onboarding on screen until it's done, even for an account that
   * could open the app at once.
   */
  holding: boolean;
};

const initial: OnboardingState = {
  step: "welcome",
  history: [],
  direction: 1,
  reset: { email: "", token: null },
  answers: noAnswers,
  template: null,
  leftOut: [],
  signUp: { email: "", password: "" },
  saveError: null,
  billing: "yearly",
  newPlanId: null,
  planCurrency: null,
  signedInAs: null,
  holding: false,
};

export const useOnboarding = create<OnboardingState>()(() => initial);

export function goTo(step: Step): void {
  const { step: current, history } = useOnboarding.getState();
  if (step === current) return;
  useOnboarding.setState({
    step,
    history: [...history, current],
    direction: 1,
    signedInAs: null,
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
    signedInAs: null,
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

/** Moves on without keeping this step to come back to (Building → preview). */
export function replaceWith(step: Step): void {
  useOnboarding.setState({ step, direction: 1 });
}

/**
 * From the preview back to the first question that shapes the plan. The
 * questions before it stay behind it, even for a user who resumed at the
 * preview with no way back yet.
 */
export function editAnswers(): void {
  const { history } = useOnboarding.getState();
  const index = history.lastIndexOf("household");
  useOnboarding.setState({
    step: "household",
    history:
      index >= 0
        ? history.slice(0, index)
        : QUESTIONNAIRE.slice(0, QUESTIONNAIRE.indexOf("household")),
    direction: -1,
  });
}

export function setReset(reset: Partial<OnboardingState["reset"]>): void {
  useOnboarding.setState((state) => ({ reset: { ...state.reset, ...reset } }));
}

/** Answers the template doesn't depend on. */
const NOT_IN_TEMPLATE: readonly (keyof Answers)[] = ["firstName", "heardFrom"];

/**
 * Changes answers. Changing one the template is built from means building
 * it again.
 */
export function setAnswers(answers: Partial<Answers>): void {
  const reshapes = Object.keys(answers).some(
    (key) => !NOT_IN_TEMPLATE.includes(key as keyof Answers),
  );
  useOnboarding.setState((state) => ({
    answers: { ...state.answers, ...answers },
    template: reshapes ? null : state.template,
  }));
}

/**
 * What was turned off stays off in a template built again from other answers,
 * while it's still in there. One that goes and comes back was asked for.
 */
export function setTemplate(template: PlanTemplate): void {
  const names = template.groups.flatMap((g) => g.categories.map((c) => c.name));
  useOnboarding.setState(({ leftOut }) => ({
    template,
    leftOut: leftOut.filter((name) => names.includes(name)),
  }));
}

/** Leaves a category out of the plan, or takes it back in. */
export function toggleCategory(name: string): void {
  useOnboarding.setState(({ leftOut }) => ({
    leftOut: leftOut.includes(name)
      ? leftOut.filter((other) => other !== name)
      : [...leftOut, name],
  }));
}

export function setSignUp(signUp: OnboardingState["signUp"]): void {
  useOnboarding.setState({ signUp });
}

export function setSaveError(saveError: string | null): void {
  useOnboarding.setState({ saveError });
}

/**
 * A signed-in user without a plan starts here: at the preview if they
 * already built one on this phone, otherwise at the first question (with
 * the name their account has). There's no way back to the signed-out pages.
 */
export function startSignedIn(firstName: string | null): void {
  const { answers, template } = useOnboarding.getState();
  useOnboarding.setState({
    step: template ? "preview" : "firstName",
    history: [],
    direction: 1,
    answers:
      answers.firstName || !firstName ? answers : { ...answers, firstName },
  });
}

/**
 * Signed in without access: the paywall, with nothing to go back to.
 * A user who is part way through onboarding keeps their answers for after.
 */
export function showPaywall(): void {
  const { step } = useOnboarding.getState();
  if (step === "paywall") return;
  useOnboarding.setState({ step: "paywall", history: [], direction: 1 });
}

/** The plan exists: "Your plan is ready", to pick its currency. */
export function showReady(planId: string): void {
  useOnboarding.setState({
    step: "ready",
    history: [],
    direction: 1,
    newPlanId: planId,
    saveError: null,
  });
}

export function setBilling(billing: Billing): void {
  useOnboarding.setState({ billing });
}

export function setPlanCurrency(planCurrency: string): void {
  useOnboarding.setState({ planCurrency });
}

/** The next page confirms who's signed in. */
export function setSignedInAs(signedInAs: string | null): void {
  useOnboarding.setState({ signedInAs });
}

/** Start over at Welcome, forgetting any progress (signed out, or done). */
export function resetOnboarding(): void {
  useOnboarding.setState(initial);
  deviceStorage().remove(PROGRESS_KEY);
}

// ── Keeping progress on the device ─────────────────────────────────────────

const PROGRESS_KEY = "onboarding.progress";

type SavedProgress = Pick<
  OnboardingState,
  "step" | "history" | "answers" | "template"
> & {
  email: string;
  leftOut?: readonly string[];
  newPlanId?: string | null;
  planCurrency?: string | null;
};

/** Saves progress on every change to it. Returns the unsubscribe. */
export function keepProgress(): () => void {
  return useOnboarding.subscribe((state, previous) => {
    const changed =
      state.step !== previous.step ||
      state.answers !== previous.answers ||
      state.template !== previous.template ||
      state.leftOut !== previous.leftOut ||
      state.signUp.email !== previous.signUp.email ||
      state.newPlanId !== previous.newPlanId ||
      state.planCurrency !== previous.planCurrency;
    if (!changed) return;
    // Before the questionnaire (Welcome, Sign in) only answers are worth
    // keeping, and only if there are any.
    if (!RESUMABLE.includes(state.step) && state.answers === noAnswers) return;
    // The code page comes back as Create account: resending the code needs
    // the password, which isn't kept.
    const codePage = state.step === "verifyEmail";
    const saved: SavedProgress = {
      step: codePage ? "createAccount" : state.step,
      history: codePage ? state.history.slice(0, -1) : state.history,
      answers: state.answers,
      template: state.template,
      leftOut: state.leftOut,
      email: state.signUp.email,
      newPlanId: state.newPlanId,
      planCurrency: state.planCurrency,
    };
    deviceStorage().set(PROGRESS_KEY, JSON.stringify(saved));
  });
}

/**
 * Puts back the progress saved on this phone. A step outside the
 * questionnaire (Sign in, Forgot password) starts over at Welcome, with the
 * answers kept.
 */
export function restoreProgress(): void {
  const raw = deviceStorage().getString(PROGRESS_KEY);
  if (!raw) return;
  let saved: SavedProgress;
  try {
    saved = JSON.parse(raw) as SavedProgress;
  } catch {
    deviceStorage().remove(PROGRESS_KEY);
    return;
  }
  // Ready needs the plan it shows.
  const resumable =
    RESUMABLE.includes(saved.step) &&
    (saved.step !== "ready" || Boolean(saved.newPlanId));
  useOnboarding.setState({
    step: resumable ? saved.step : "welcome",
    history: resumable ? saved.history : [],
    direction: 1,
    answers: { ...noAnswers, ...saved.answers },
    template: saved.template,
    leftOut: saved.leftOut ?? [],
    signUp: { email: saved.email ?? "", password: "" },
    newPlanId: saved.newPlanId ?? null,
    planCurrency: saved.planCurrency ?? null,
  });
}
