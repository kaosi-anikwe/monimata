// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Onboarding: one screen, one stage, a page per step
 * (docs/onboarding-motion.md). The stage moves between poses while pages
 * swap over it: the old page fades out quickly as the new one's content
 * rises in, item by item.
 *
 * It serves a signed-out user (Welcome, Sign in, the questionnaire, Create
 * account) and a signed-in user who can't use the app yet: without a trial
 * or subscription (the paywall), or without a plan (the questionnaire,
 * which ends by creating it, then "Your plan is ready"). Progress is kept
 * on the phone, so a cold start resumes it.
 *
 * On a cold start the stage's first frame is a copy of the native splash;
 * once it's drawn the splash hides and the stage springs into the step.
 */
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BackHandler,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { signOut, useSession } from "@/lib/auth/session";
import { hideSplash, splashIsShowing } from "@/lib/splash";
import { useTheme } from "@/ui";

import { ProgressHeader } from "../components/ProgressHeader";
import { countProgress } from "../counts";
import { continueSignedIn } from "../finish";
import { BuildingPage, LetsBuildPage } from "../pages/BuildPages";
import { IntroPage } from "../pages/IntroPage";
import { PaywallPage } from "../pages/PaywallPage";
import { PreviewPage } from "../pages/PreviewPage";
import {
  DebtsPage,
  FirstNamePage,
  FunPage,
  GoalsPage,
  HeardFromPage,
  HouseholdPage,
  TransportPage,
} from "../pages/QuestionPages";
import { CreateAccountPage, VerifyEmailPage } from "../pages/SignUpPages";
import { ReadyPage } from "../pages/ReadyPage";
import { SocialProofPage } from "../pages/SocialProofPage";
import {
  ForgotCodePage,
  ForgotEmailPage,
  ForgotPasswordPage,
} from "../pages/ForgotPages";
import { SignInPage } from "../pages/SignInPage";
import { WelcomePage } from "../pages/WelcomePage";
import { pageExit, PageMotionProvider, type PageMotion } from "../stage/enter";
import {
  COLD_START_CONTENT_DELAY,
  PAGE_CONTENT_DELAY,
  type Frame,
  type PoseName,
} from "../stage/poses";
import { Stage } from "../stage/Stage";
import {
  goBack,
  goTo,
  keepProgress,
  poseForStep,
  progressForStep,
  resetOnboarding,
  restoreProgress,
  useOnboarding,
  type Step,
} from "../store";

/**
 * Puts back saved progress before the first frame, so a cold start lands
 * on the right step. A signed-in user goes where their access and plan say
 * (finish.ts).
 */
function resume(): true {
  restoreProgress();
  if (useSession.getState().status === "signedIn") continueSignedIn();
  return true;
}

export function OnboardingScreen() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { scheme } = useTheme();
  const reduced = useReducedMotion();
  useState(resume);
  const step = useOnboarding((state) => state.step);
  const direction = useOnboarding((state) => state.direction);

  // Cold start: hold the splash pose until the native splash is gone.
  const [coldStart] = useState(splashIsShowing);
  const [started, setStarted] = useState(() => !splashIsShowing());
  const [firstStep] = useState(step);

  const frame = useMemo<Frame>(
    () => ({ width, height, top: insets.top, bottom: insets.bottom }),
    [width, height, insets.top, insets.bottom],
  );

  const onStageLayout = useCallback(() => {
    if (started) return;
    hideSplash();
    // Start moving on the next frame, once the native splash is off screen.
    requestAnimationFrame(() => setStarted(true));
  }, [started]);

  // Android back walks back through the steps; at Welcome it leaves the app.
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", goBack);
    return () => sub.remove();
  }, []);

  // Answers and the step are saved as they change.
  useEffect(keepProgress, []);
  useEffect(countProgress, []);

  // Progress belongs to whoever is answering. It's forgotten once their
  // plan exists (this screen closes for the app), or when a signed-in
  // session ends here. Closing the app, or the screen unmounting for any
  // other reason, keeps it to resume.
  useEffect(() => {
    const stop = useSession.subscribe((session, previous) => {
      if (previous.status === "signedIn" && session.status !== "signedIn") {
        resetOnboarding();
      }
    });
    return () => {
      stop();
      if (useSession.getState().planId) resetOnboarding();
    };
  }, []);

  // Back from the first question. Signed in, there's nothing before it but
  // signing out.
  const back = useCallback(() => {
    if (goBack()) return;
    // Signing out forgets the answers (above).
    if (useSession.getState().status === "signedIn") void signOut();
  }, []);

  const pose: PoseName = started ? poseForStep[step] : "splash";

  const motion = useMemo<PageMotion>(
    () => ({
      baseDelay:
        coldStart && step === firstStep
          ? COLD_START_CONTENT_DELAY
          : PAGE_CONTENT_DELAY,
      direction: step === firstStep && coldStart ? 0 : direction,
      reduced,
    }),
    [coldStart, step, firstStep, direction, reduced],
  );

  const lightBar = scheme === "dark" || pose === "auth" || pose === "splash";
  const progress = started ? progressForStep[step] : undefined;

  return (
    <View style={styles.screen}>
      <StatusBar style={lightBar ? "light" : "dark"} animated />
      <Stage pose={pose} frame={frame} onFirstLayout={onStageLayout}>
        {started && (
          <PageMotionProvider value={motion}>
            <Animated.View
              key={step}
              exiting={pageExit(direction, reduced)}
              style={StyleSheet.absoluteFill}
            >
              <Page step={step} frame={frame} />
            </Animated.View>
          </PageMotionProvider>
        )}
        <ProgressHeader progress={progress} onBack={back} />
      </Stage>
    </View>
  );
}

function Page({ step, frame }: { step: Step; frame: Frame }) {
  switch (step) {
    case "welcome":
      return <WelcomePage />;
    case "intro":
      return <IntroPage frame={frame} onFinish={() => goTo("firstName")} />;
    case "signIn":
      return <SignInPage frame={frame} />;
    case "forgotEmail":
      return <ForgotEmailPage frame={frame} />;
    case "forgotCode":
      return <ForgotCodePage frame={frame} />;
    case "forgotPassword":
      return <ForgotPasswordPage frame={frame} />;
    case "firstName":
      return <FirstNamePage />;
    case "heardFrom":
      return <HeardFromPage />;
    case "goals":
      return <GoalsPage />;
    case "socialProof":
      return <SocialProofPage frame={frame} />;
    case "letsBuild":
      return <LetsBuildPage frame={frame} />;
    case "household":
      return <HouseholdPage />;
    case "debts":
      return <DebtsPage />;
    case "transport":
      return <TransportPage />;
    case "fun":
      return <FunPage />;
    case "building":
      return <BuildingPage frame={frame} />;
    case "preview":
      return <PreviewPage />;
    case "createAccount":
      return <CreateAccountPage frame={frame} />;
    case "verifyEmail":
      return <VerifyEmailPage frame={frame} />;
    case "paywall":
      return <PaywallPage />;
    case "ready":
      return <ReadyPage frame={frame} />;
  }
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
});
