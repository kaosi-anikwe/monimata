// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useEffect, type ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, {
  useAnimatedProps,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle } from "react-native-svg";

import { easing } from "../internal/motion";
import { useTheme } from "../theme/ThemeProvider";
import { motion, sizes } from "../tokens";
import { clamp01, progressColor, type ProgressTone } from "./progressTone";

export type ProgressRingProps = {
  /** 0 to 1; values outside are clamped. */
  value: number;
  size?: number;
  strokeWidth?: number;
  tone?: ProgressTone;
  /** Centre content: a category emoji or an icon. */
  children?: ReactNode;
  accessibilityLabel: string;
  style?: StyleProp<ViewStyle>;
};

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/**
 * Circular progress around an icon or emoji (category rows, loan overview).
 * Like ProgressBar, a new value sweeps the arc round; the first render draws
 * it in place.
 */
export function ProgressRing({
  value,
  size = sizes.ring.size,
  strokeWidth = sizes.ring.stroke,
  tone = "positive",
  children,
  accessibilityLabel,
  style,
}: ProgressRingProps) {
  const { colors } = useTheme();
  const fraction = clamp01(value);
  const r = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * r;
  const c = size / 2;

  // Starts at the current value, so mounting doesn't animate.
  const progress = useSharedValue(fraction);
  useEffect(() => {
    progress.set(
      withTiming(fraction, {
        duration: motion.duration.slow,
        easing: easing.out,
      }),
    );
  }, [fraction, progress]);

  const arc = useAnimatedProps(() => ({
    strokeDashoffset: circumference * (1 - progress.get()),
    // At zero the round cap would still draw a dot.
    strokeOpacity: progress.get() > 0 ? 1 : 0,
  }));

  return (
    <View
      // An empty label: what it's in already says it.
      accessible={accessibilityLabel !== ""}
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(fraction * 100) }}
      style={[{ width: size, height: size }, styles.center, style]}
    >
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle
          cx={c}
          cy={c}
          r={r}
          stroke={colors.background.track}
          strokeWidth={strokeWidth}
          fill="none"
        />
        <AnimatedCircle
          animatedProps={arc}
          cx={c}
          cy={c}
          r={r}
          stroke={progressColor(colors, tone)}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={`${circumference} ${circumference}`}
          fill="none"
          transform={`rotate(-90 ${c} ${c})`}
        />
      </Svg>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: "center", justifyContent: "center" },
});
