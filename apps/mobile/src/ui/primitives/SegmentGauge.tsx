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
/** The visible gap between segments, in degrees of the arc. */
const GAP = 6;

/**
 * A half-circle split into rounded segments, one per share (Figma
 * "Everyday Spendings"). With nothing to split, it's an empty track.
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
  const cap = (STROKE / 2 / radius) * (180 / Math.PI);
  const centre = { x: width / 2, y: width / 2 };
  const height = width / 2 + STROKE / 2;
  const total = segments.reduce((sum, s) => sum + Math.max(0, s.value), 0);
  const shown = segments.filter((s) => s.value > 0);
  const gaps = Math.max(0, shown.length - 1) * GAP;

  // Each segment starts where the last ended, less a gap.
  const arcs = shown.reduce<{ from: number; to: number; color: string }[]>(
    (done, segment) => {
      const from = done.length ? done[done.length - 1]!.to - GAP : 180;
      const sweep = ((180 - gaps) * segment.value) / total;
      return [...done, { from, to: from - sweep, color: segment.color }];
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
  if (from <= to) {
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
