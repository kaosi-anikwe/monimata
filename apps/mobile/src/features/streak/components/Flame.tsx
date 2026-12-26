// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useId } from "react";
import { StyleSheet, View, type ViewStyle } from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";
import Svg, { Defs, LinearGradient, Path, Stop } from "react-native-svg";

import { useTheme } from "@/ui";

/**
 * The Streak's flame. Drawn rather than the 🔥 emoji, so its body and its core
 * can move on their own, and so it's the app's green on every phone.
 */
export function Flame({
  size,
  lit = true,
  flickers = false,
}: {
  size: number;
  lit?: boolean;
  /** Moves for a few seconds, then rests. */
  flickers?: boolean;
}) {
  const { colors } = useTheme();
  const { flame, core, unlit, unlitCore } = colors.streak;
  const fill = useId();
  const moves = !useReducedMotion() && flickers && lit;
  return (
    <View
      style={{ width: size, height: size }}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <Animated.View
        style={[StyleSheet.absoluteFill, styles.rooted, moves && SWAY]}
      >
        <Svg width={size} height={size} viewBox="0 0 64 64">
          <Defs>
            <LinearGradient id={fill} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0.15" stopColor={flame[0]} />
              <Stop offset="1" stopColor={flame[1]} />
            </LinearGradient>
          </Defs>
          <Path d={BODY} fill={lit ? `url(#${fill})` : unlit} />
        </Svg>
      </Animated.View>
      <Animated.View
        style={[StyleSheet.absoluteFill, styles.rooted, moves && LICK]}
      >
        <Svg width={size} height={size} viewBox="0 0 64 64">
          <Path d={CORE} fill={lit ? core : unlitCore} />
        </Svg>
      </Animated.View>
    </View>
  );
}

const BODY =
  "M33 3C35 15 51 21 53 38C54 51 44.5 61 32 61C19.5 61 10 51.5 11 39.5C11.7 31.5 16.5 27 18.5 19.5C22 21.5 24.3 24.5 25.3 28C30.5 22 33.5 13.5 33 3Z";
const CORE =
  "M33.5 31C34.5 37.5 42.5 40.5 42.5 48.5C42.5 54.5 38 58.5 32 58.5C26 58.5 21.5 54.5 21.5 48.8C21.5 44 24.6 42 26 38.3C27.8 39.3 28.9 40.8 29.5 42.5C32.2 39.8 33.8 35.8 33.5 31Z";

/** The core moves faster than the body, so the two never look like one. */
const flicker = (
  from: ViewStyle["transform"],
  to: ViewStyle["transform"],
  period: number,
  times: number,
) =>
  ({
    animationName: { from: { transform: from }, to: { transform: to } },
    animationDuration: period,
    animationIterationCount: times,
    animationDirection: "alternate",
    animationTimingFunction: "ease-in-out",
  }) as ViewStyle;

// Even counts, so each ends where it began.
const SWAY = flicker(
  [{ scaleY: 1 }, { skewX: "0deg" }],
  [{ scaleY: 1.05 }, { skewX: "-3deg" }],
  620,
  10,
);
const LICK = flicker(
  [{ scaleY: 1 }, { scaleX: 1 }],
  [{ scaleY: 1.16 }, { scaleX: 0.92 }],
  410,
  14,
);

const styles = StyleSheet.create({
  // It grows and sways from its foot.
  rooted: { transformOrigin: "50% 100%" },
});
