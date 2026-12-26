// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * A signed-in cold start: the splash's green gives way to the Welcome
 * gradient as the logo bounces, then the whole curtain fades to show the
 * app. About 800 ms, no coins. It lies over the app, which renders beneath
 * it from the first frame.
 *
 * With a `greeting` it's the hand-off from onboarding instead (a
 * returning user signing in): the Welcome gradient fades in over the last
 * page, the logo bounces with "Welcome back, Ada" under it, and the curtain
 * lifts a little later, so the line can be read.
 */
import { useCallback, useState } from "react";
import {
  AccessibilityInfo,
  StyleSheet,
  useWindowDimensions,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { hideSplash } from "@/lib/splash";
import { space, Text, useTheme } from "@/ui";

import { LOGO_BASE, LogoMark, SPLASH_LOGO } from "../stage/art";

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

export function LaunchCurtain({
  onDone,
  greeting,
}: {
  onDone: () => void;
  greeting?: string;
}) {
  const { colors } = useTheme();
  const { width, height } = useWindowDimensions();
  const reduced = useReducedMotion();
  const handoff = greeting !== undefined;
  const green = useSharedValue(handoff ? 0 : 1);
  const scale = useSharedValue(1);
  const curtain = useSharedValue(handoff ? 0 : 1);
  const words = useSharedValue(0);
  const [started, setStarted] = useState(false);

  const start = useCallback(() => {
    if (started) return;
    setStarted(true);
    if (handoff) {
      AccessibilityInfo.announceForAccessibility(greeting);
      words.set(
        withDelay(160, withTiming(1, { duration: 320, easing: EASE_OUT })),
      );
    } else {
      hideSplash();
      green.set(withTiming(0, { duration: 450, easing: EASE_OUT }));
    }
    if (!reduced) {
      scale.set(
        withDelay(
          60,
          withSequence(
            withTiming(1.08, { duration: 180, easing: EASE_OUT }),
            withSpring(1, { duration: 520, dampingRatio: 0.5 }),
          ),
        ),
      );
    }
    const lift = withTiming(
      0,
      { duration: 240, easing: EASE_OUT },
      (finished) => {
        if (finished) scheduleOnRN(onDone);
      },
    );
    if (handoff) {
      curtain.set(
        withSequence(
          withTiming(1, { duration: 180, easing: EASE_OUT }),
          withDelay(reduced ? 700 : 900, lift),
        ),
      );
    } else {
      curtain.set(withDelay(reduced ? 300 : 560, lift));
    }
  }, [
    started,
    handoff,
    greeting,
    reduced,
    green,
    scale,
    curtain,
    words,
    onDone,
  ]);

  // Fading, the curtain swells a little (to 1.04), as if lifting off the app.
  const curtainStyle = useAnimatedStyle(() => ({
    opacity: curtain.get(),
    transform: [{ scale: reduced ? 1 : 1 + (1 - curtain.get()) * 0.04 }],
  }));
  const greenStyle = useAnimatedStyle(() => ({ opacity: green.get() }));
  const logoStyle = useAnimatedStyle(() => ({
    transform: [{ scale: (scale.get() * SPLASH_LOGO) / LOGO_BASE }],
  }));
  const wordsStyle = useAnimatedStyle(() => ({
    opacity: words.get(),
    transform: [{ translateY: reduced ? 0 : (1 - words.get()) * 8 }],
  }));

  const o = colors.onboarding;
  return (
    <Animated.View
      pointerEvents="none"
      onLayout={start}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        StyleSheet.absoluteFill,
        {
          experimental_backgroundImage: `linear-gradient(180deg, ${o.welcome[0]} 0%, ${o.welcome[1]} 100%)`,
        },
        curtainStyle,
      ]}
    >
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: o.splash },
          greenStyle,
        ]}
      />
      <Animated.View
        style={[
          styles.logo,
          { left: width / 2 - LOGO_BASE / 2, top: height / 2 - LOGO_BASE / 2 },
          logoStyle,
        ]}
      >
        <LogoMark />
      </Animated.View>
      {handoff && (
        <Animated.View
          style={[
            styles.greeting,
            {
              top:
                height / 2 +
                (LOGO_BASE * SPLASH_LOGO) / LOGO_BASE / 2 +
                space[6],
            },
            wordsStyle,
          ]}
        >
          <Text
            variant="titleLargeEmphasized"
            style={{ color: colors.text.primary }}
          >
            {greeting}
          </Text>
        </Animated.View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  logo: { position: "absolute", width: LOGO_BASE, height: LOGO_BASE },
  greeting: {
    position: "absolute",
    left: space[6],
    right: space[6],
    alignItems: "center",
  },
});
