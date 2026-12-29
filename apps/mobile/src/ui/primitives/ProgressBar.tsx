// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, {
  useReducedMotion,
  type CSSTransitionProperties,
} from "react-native-reanimated";

import { cssEasing } from "../internal/motion";
import { useTheme } from "../theme/ThemeProvider";
import { motion, radius, shadows, sizes } from "../tokens";
import { clamp01, progressColor, type ProgressTone } from "./progressTone";

export type ProgressBarProps = {
  /** 0 to 1; values outside are clamped. */
  value: number;
  /** `thin` 6 (questionnaire), `md` 14 (loans, categories), `lg` 24 (target card). */
  size?: keyof typeof sizes.progress;
  tone?: ProgressTone;
  /** Lime glow behind the fill (target card on dark green). */
  glow?: boolean;
  /** e.g. "Rent target". The percentage is announced with it. */
  accessibilityLabel: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * Horizontal progress. A new value eases the fill to its width (assigning
 * money shows the bar growing); the first render draws it in place, so a
 * screen of bars doesn't replay on every visit.
 */
export function ProgressBar({
  value,
  size = "md",
  tone = "brand",
  glow = false,
  accessibilityLabel,
  style,
}: ProgressBarProps) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const fraction = clamp01(value);
  const height = sizes.progress[size];
  const [from, to] = colors.gradient.progress;

  return (
    <View
      // An empty label: what it's in already says it.
      accessible={accessibilityLabel !== ""}
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(fraction * 100) }}
      style={[
        styles.track,
        { height, backgroundColor: colors.background.track },
        style,
      ]}
    >
      {/* Always mounted (zero width when empty), so a first value grows in too. */}
      <Animated.View
        style={[
          styles.fill,
          !reduceMotion && fillTransition,
          {
            width: `${fraction * 100}%`,
            minWidth: fraction > 0 ? height : 0,
            backgroundColor: progressColor(colors, tone),
            experimental_backgroundImage:
              tone === "brand"
                ? `linear-gradient(90deg, ${from}, ${to})`
                : undefined,
            boxShadow: glow && fraction > 0 ? shadows.glow : undefined,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    borderRadius: radius.full,
    overflow: "hidden",
    alignSelf: "stretch",
  },
  // Absolute and childless, so animating its width re-lays-out nothing else.
  fill: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    borderRadius: radius.full,
  },
});

const fillTransition: CSSTransitionProperties<ViewStyle> = {
  transitionProperty: "width",
  transitionDuration: motion.duration.slow,
  transitionTimingFunction: cssEasing.out,
};
