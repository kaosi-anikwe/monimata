/**
 * The onboarding screen keeps questionnaire progress across closing the app,
 * and forgets it once it belongs to nobody: the plan exists, or the session
 * that answered ended.
 */
import { act, render, screen } from "@testing-library/react-native";

import { useSession } from "@/lib/auth/session";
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

const PROGRESS = "onboarding.progress";

function signedOut() {
  useSession.setState({
    status: "signedOut",
    userId: null,
    planId: null,
    endedBecause: null,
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
    <ThemeProvider>
      <OnboardingScreen />
    </ThemeProvider>,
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
  useSession.setState({ status: "signedIn", userId: "u1", planId: null });
  const view = await show();
  await act(() => useSession.setState({ planId: "plan-1" }));
  await view.unmount();
  expect(deviceStorage().getString(PROGRESS)).toBeUndefined();
});

test("a signed-in session ending forgets it", async () => {
  savedProgress();
  useSession.setState({ status: "signedIn", userId: "u1", planId: null });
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
