// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The onboarding screen keeps questionnaire progress across closing the app,
 * and forgets it once it belongs to nobody: the plan exists, or the session
 * that answered ended.
 */
import { QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react-native";

import { useSession } from "@/lib/auth/session";
import { queryClient } from "@/lib/query/queryClient";
import { hideSplash } from "@/lib/splash";
import { deviceStorage } from "@/lib/storage/storage";
import { ThemeProvider } from "@/ui";

import { OnboardingScreen } from "../screens/OnboardingScreen";
import {
  keepProgress,
  resetOnboarding,
  setAnswers,
  useOnboarding,
} from "../store";

jest.mock("expo-router", () =>
  jest
    .requireActual<typeof import("@/test/router")>("@/test/router")
    .routerMock(),
);

const PROGRESS = "onboarding.progress";

function signedOut() {
  useSession.setState({
    status: "signedOut",
    userId: null,
    planId: null,
    accessUntil: null,
    endedBecause: null,
  });
}

/** Signed in with a trial running, and no plan yet. */
function signedInWithAccess() {
  useSession.setState({
    status: "signedIn",
    userId: "u1",
    planId: null,
    accessUntil: Date.now() + 86_400_000,
    ownAccessUntil: Date.now() + 86_400_000,
  });
}

/** Answers saved on the phone, as if from an earlier run. */
function savedProgress() {
  const stop = keepProgress();
  useOnboarding.setState({ step: "goals", history: ["welcome", "firstName"] });
  setAnswers({ firstName: "Bola" });
  stop();
  useOnboarding.setState({
    step: "welcome",
    history: [],
    answers: { ...useOnboarding.getState().answers, firstName: "" },
  });
}

function show() {
  return render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <OnboardingScreen />
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

// A warm start: the native splash is already gone, so pages show at once.
beforeAll(hideSplash);

beforeEach(() => {
  resetOnboarding();
  signedOut();
});

test("opens where the questionnaire was left", async () => {
  savedProgress();
  await show();
  expect(useOnboarding.getState()).toMatchObject({
    step: "goals",
    answers: { firstName: "Bola" },
  });
  expect(await screen.findByText("Why are you here, Bola?")).toBeTruthy();
});

test("closing keeps the progress", async () => {
  savedProgress();
  const view = await show();
  await view.unmount();
  expect(deviceStorage().getString(PROGRESS)).toContain("Bola");
});

test("leaving for the app with a plan forgets it", async () => {
  savedProgress();
  signedInWithAccess();
  const view = await show();
  await act(() => useSession.setState({ planId: "plan-1" }));
  await view.unmount();
  expect(deviceStorage().getString(PROGRESS)).toBeUndefined();
});

test("a signed-in session ending forgets it", async () => {
  savedProgress();
  signedInWithAccess();
  await show();
  // Signed in without a plan: the questionnaire, with nowhere to go back to.
  expect(useOnboarding.getState().history).toEqual([]);
  await act(() => signedOut());
  expect(deviceStorage().getString(PROGRESS)).toBeUndefined();
  expect(useOnboarding.getState()).toMatchObject({
    step: "welcome",
    answers: { firstName: "" },
  });
});

test("signed in without a trial or subscription: the paywall, with no way back", async () => {
  savedProgress();
  useSession.setState({
    status: "signedIn",
    userId: "u1",
    planId: "plan-1",
    accessUntil: Date.now() - 1000,
  });
  await show();
  expect(useOnboarding.getState()).toMatchObject({
    step: "paywall",
    history: [],
    // Kept, to make the plan from once the trial starts.
    answers: { firstName: "Bola" },
  });
});

test("opens Your plan is ready again with its plan", async () => {
  deviceStorage().set(
    PROGRESS,
    JSON.stringify({
      step: "ready",
      history: [],
      answers: {},
      template: null,
      email: "",
      newPlanId: "plan-9",
      planCurrency: "GHS",
    }),
  );
  signedInWithAccess();
  await show();
  expect(useOnboarding.getState()).toMatchObject({
    step: "ready",
    newPlanId: "plan-9",
    planCurrency: "GHS",
  });
});
