// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useId } from "react";
import {
  StyleSheet,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  useReducedMotion,
  type CSSTransitionProperties,
} from "react-native-reanimated";
import Svg, { Defs, Path, Pattern, Rect } from "react-native-svg";

import { cssEasing } from "../internal/motion";
import { useTheme } from "../theme/ThemeProvider";
import { motion, radius, sizes } from "../tokens";
import { progressColor, type ProgressTone } from "./progressTone";

export type FundingBarProps = {
  /** Money spent out of what was given. Drawn striped. */
  spent: number;
  /** Money given and not yet spent. Drawn solid. */
  available: number;
  /** Spent beyond what was given. Drawn solid red. */
  overspent?: number;
  /** Still to give. Left as empty track. */
  needed?: number;
  /** The colour of spent and available. */
  tone?: ProgressTone;
  size?: keyof typeof sizes.progress;
  /** e.g. "Rent". The funded percentage is announced with it. */
  accessibilityLabel: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * A YNAB-style bar of one month's money: what's been spent (striped), what's
 * left (solid), any overspending (red) and what's still needed (empty). The
 * parts share the bar by their amounts, and a change eases each to its new
 * width.
 */
export function FundingBar({
  spent,
  available,
  overspent = 0,
  needed = 0,
  tone = "positive",
  size = "md",
  accessibilityLabel,
  testID,
  style,
}: FundingBarProps) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const parts = [spent, available, overspent, needed].map((part) =>
    Math.max(0, part),
  );
  const total = parts.reduce((sum, part) => sum + part, 0);
  const share = (part: number) => (total > 0 ? (part / total) * 100 : 0);
  const funded = total > 0 ? (parts[0] + parts[1]) / total : 0;
  const color = progressColor(colors, tone);
  const transition = reduceMotion ? undefined : widthTransition;

  return (
    <View
      // An empty label: what it's in already says it.
      accessible={accessibilityLabel !== ""}
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(funded * 100) }}
      testID={testID}
      style={[
        styles.track,
        {
          height: sizes.progress[size],
          backgroundColor: colors.background.track,
        },
        style,
      ]}
    >
      <Animated.View
        style={[styles.part, transition, { width: `${share(parts[0])}%` }]}
      >
        <Stripes color={color} />
      </Animated.View>
      <Animated.View
        style={[
          styles.part,
          transition,
          { width: `${share(parts[1])}%`, backgroundColor: color },
        ]}
      />
      <Animated.View
        style={[
          styles.part,
          transition,
          {
            width: `${share(parts[2])}%`,
            backgroundColor: colors.status.dangerFill,
          },
        ]}
      />
    </View>
  );
}

const TILE = 8;
/**
 * One "/" stripe and the corner of the next, so tiles join up. The diagonals
 * are in the tile itself: iOS clips a pattern that `patternTransform` rotates
 * into a row of triangles.
 */
const STRIPES = `M0 ${TILE}L${TILE} 0H${TILE / 2}L0 ${TILE / 2}ZM${TILE} ${TILE}V${TILE / 2}L${TILE / 2} ${TILE}Z`;

/**
 * Diagonal stripes of `color` over the track. They're as wide as a bar can be,
 * and the part shows as many as it has room for: stripes as wide as the part
 * aren't all drawn again as it grows, which leaves a gap after them.
 */
function Stripes({ color }: { color: string }) {
  const { width } = useWindowDimensions();
  // useId's ":" isn't safe inside url(#…).
  const id = `stripes-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <Svg style={[styles.stripes, { width }]}>
      <Defs>
        <Pattern
          id={id}
          patternUnits="userSpaceOnUse"
          width={TILE}
          height={TILE}
        >
          <Path d={STRIPES} fill={color} />
        </Pattern>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: "row",
    borderRadius: radius.full,
    overflow: "hidden",
    alignSelf: "stretch",
  },
  part: { height: "100%", overflow: "hidden" },
  stripes: { position: "absolute", top: 0, bottom: 0, left: 0 },
});

const widthTransition: CSSTransitionProperties<ViewStyle> = {
  transitionProperty: "width",
  transitionDuration: motion.duration.slow,
  transitionTimingFunction: cssEasing.out,
};
