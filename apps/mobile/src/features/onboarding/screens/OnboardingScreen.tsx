/**
 * Onboarding for a signed-out user: one screen, one stage, a page per step
 * (docs/onboarding-motion.md). The stage moves between poses while pages
 * swap over it: the old page fades out quickly as the new one's content
 * rises in, item by item.
 *
 * On a cold start the stage's first frame is a copy of the native splash;
 * once it's drawn the splash hides and the stage springs into Welcome.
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

import { hideSplash, splashIsShowing } from "@/lib/splash";
import { useTheme } from "@/ui";

import { IntroPage } from "../pages/IntroPage";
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
  poseForStep,
  resetOnboarding,
  useOnboarding,
  type Step,
} from "../store";

export function OnboardingScreen() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { scheme } = useTheme();
  const reduced = useReducedMotion();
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

  // Signing in leaves this screen; the next visit starts at Welcome.
  useEffect(() => () => resetOnboarding(), []);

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
      </Stage>
    </View>
  );
}

function Page({ step, frame }: { step: Step; frame: Frame }) {
  switch (step) {
    case "welcome":
      return <WelcomePage />;
    case "intro":
      // The questionnaire (step 7c) is where the intro leads.
      return <IntroPage frame={frame} />;
    case "signIn":
      return <SignInPage frame={frame} />;
    case "forgotEmail":
      return <ForgotEmailPage frame={frame} />;
    case "forgotCode":
      return <ForgotCodePage frame={frame} />;
    case "forgotPassword":
      return <ForgotPasswordPage frame={frame} />;
  }
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
});
