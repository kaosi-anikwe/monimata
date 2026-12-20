/**
 * A signed-in cold start: the splash's green gives way to the Welcome
 * gradient as the logo bounces, then the whole curtain fades to show the
 * app. About 800 ms, no coins. It lies over the app, which renders beneath
 * it from the first frame.
 */
import { useCallback, useState } from "react";
import { StyleSheet, useWindowDimensions } from "react-native";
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
import { useTheme } from "@/ui";

import { LOGO_BASE, LogoMark, SPLASH_LOGO } from "../stage/art";

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

export function LaunchCurtain({ onDone }: { onDone: () => void }) {
  const { colors } = useTheme();
  const { width, height } = useWindowDimensions();
  const reduced = useReducedMotion();
  const green = useSharedValue(1);
  const scale = useSharedValue(1);
  const curtain = useSharedValue(1);
  const [started, setStarted] = useState(false);

  const start = useCallback(() => {
    if (started) return;
    setStarted(true);
    hideSplash();
    green.set(withTiming(0, { duration: 450, easing: EASE_OUT }));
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
    curtain.set(
      withDelay(
        reduced ? 300 : 560,
        withTiming(0, { duration: 240, easing: EASE_OUT }, (finished) => {
          if (finished) scheduleOnRN(onDone);
        }),
      ),
    );
  }, [started, reduced, green, scale, curtain, onDone]);

  // Fading, the curtain swells a little (to 1.04), as if lifting off the app.
  const curtainStyle = useAnimatedStyle(() => ({
    opacity: curtain.get(),
    transform: [{ scale: reduced ? 1 : 1 + (1 - curtain.get()) * 0.04 }],
  }));
  const greenStyle = useAnimatedStyle(() => ({ opacity: green.get() }));
  const logoStyle = useAnimatedStyle(() => ({
    transform: [{ scale: (scale.get() * SPLASH_LOGO) / LOGO_BASE }],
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
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  logo: { position: "absolute", width: LOGO_BASE, height: LOGO_BASE },
});
