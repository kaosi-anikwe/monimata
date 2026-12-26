// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Path } from "react-native-svg";

import { useTheme } from "../theme/ThemeProvider";
import { space } from "../tokens";

export type GaugeSegment = {
  /** Its share of the arc, against the other segments' values. */
  value: number;
  color: string;
};

export type SegmentGaugeProps = {
  segments: readonly GaugeSegment[];
  /** Drawn inside the arc ("Available ₦92,300"). */
  children?: ReactNode;
  /** The whole gauge, read as one ("Everyday Spendings, …"). */
  accessibilityLabel: string;
  /** The arc's width; it's half as tall. */
  width?: number;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

const STROKE = 14;
/** The visible gap between segments, along the arc: Material's, between arcs. */
const GAP = 4;

/**
 * A half-circle split into rounded segments, one per share (Figma
 * "Everyday Spendings"), with the same gap between each. A share too small
 * to show is a dot, and the rest give up the room for it. With nothing to
 * split, it's an empty track.
 */
export function SegmentGauge({
  segments,
  children,
  accessibilityLabel,
  width = 240,
  testID,
  style,
}: SegmentGaugeProps) {
  const { colors } = useTheme();
  const radius = (width - STROKE) / 2;
  // A round cap reaches half the stroke past its arc's end, so each arc
  // stops that far short: the gaps and the ends show as drawn.
  const cap = degrees(STROKE / 2, radius);
  const gap = degrees(GAP, radius);
  const centre = { x: width / 2, y: width / 2 };
  const height = width / 2 + STROKE / 2;
  const shown = segments.filter((s) => s.value > 0);
  const sweeps = sweepsOf(
    shown.map((s) => s.value),
    180 - Math.max(0, shown.length - 1) * gap,
    cap * 2,
  );

  // Each segment starts where the last ended, less a gap.
  const arcs = shown.reduce<{ from: number; to: number; color: string }[]>(
    (done, segment, i) => {
      const from = done.length ? done[done.length - 1]!.to - gap : 180;
      return [...done, { from, to: from - sweeps[i]!, color: segment.color }];
    },
    [],
  );

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      style={[styles.box, { width, minHeight: height }, style]}
      testID={testID}
    >
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        {arcs.length === 0 ? (
          <Path
            d={arcPath(centre, radius, 180 - cap, cap)}
            stroke={colors.background.track}
            testID={testID ? `${testID}-track` : undefined}
            strokeWidth={STROKE}
            strokeLinecap="round"
            fill="none"
          />
        ) : (
          arcs.map((arc, i) => (
            <Path
              key={i}
              d={arcPath(centre, radius, arc.from - cap, arc.to + cap)}
              stroke={arc.color}
              testID={testID ? `${testID}-segment` : undefined}
              strokeWidth={STROKE}
              strokeLinecap="round"
              fill="none"
            />
          ))
        )}
      </Svg>
      <View style={[styles.inside, { paddingTop: width / 4 }]}>{children}</View>
    </View>
  );
}

/** A length along the arc, in degrees of it. */
function degrees(length: number, radius: number): number {
  return (length / radius) * (180 / Math.PI);
}

/**
 * Splits an arc between values, in degrees, with none under `least`: the two
 * round caps of a dot, which would otherwise cover the gap beside it.
 */
export function sweepsOf(
  values: readonly number[],
  arc: number,
  least: number,
): number[] {
  // Raising one to the least takes room from the rest, which can push
  // another under it, so this repeats until none is.
  const raised = new Set<number>();
  for (;;) {
    const rest = values.reduce(
      (sum, v, i) => (raised.has(i) ? sum : sum + v),
      0,
    );
    const room = arc - raised.size * least;
    const share = (value: number) => (room * value) / rest;
    const small = values.findIndex(
      (value, i) => !raised.has(i) && share(value) < least,
    );
    if (small === -1 || raised.size === values.length - 1) {
      return values.map((value, i) =>
        raised.has(i) ? least : Math.max(0, share(value)),
      );
    }
    raised.add(small);
  }
}

/**
 * An arc from one angle to another (degrees, 180 at the left, 0 at the
 * right). One too short to draw is a dot: its round cap alone.
 */
function arcPath(
  centre: { x: number; y: number },
  radius: number,
  from: number,
  to: number,
): string {
  const point = (deg: number) => {
    const rad = (deg * Math.PI) / 180;
    return `${centre.x + radius * Math.cos(rad)} ${centre.y - radius * Math.sin(rad)}`;
  };
  if (from - to < 0.01) {
    const middle = point((from + to) / 2);
    return `M ${middle} L ${middle}`;
  }
  const large = from - to > 180 ? 1 : 0;
  return `M ${point(from)} A ${radius} ${radius} 0 ${large} 1 ${point(to)}`;
}

const styles = StyleSheet.create({
  box: { alignSelf: "center" },
  inside: {
    alignItems: "center",
    gap: space[0.5],
    paddingHorizontal: STROKE * 2,
  },
});
