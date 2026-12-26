// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useRef, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type ScrollViewInstance,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  useReducedMotion,
  type CSSAnimationProperties,
  type CSSTransitionProperties,
} from "react-native-reanimated";
import Svg, { Line, Path } from "react-native-svg";

import { chartScale } from "../internal/chartScale";
import { curve } from "../internal/curve";
import { selectionFeedback } from "../internal/feedback";
import { cssEasing } from "../internal/motion";
import { useTheme } from "../theme/ThemeProvider";
import { motion, radius, space } from "../tokens";
import { Text } from "./Text";

/** What a chart's bars stand for: `lime` for what most charts have one of,
 * `slate` beside it, and `danger` for what's owed. */
export type ChartTone = "lime" | "slate" | "danger";

export type ChartColumn = {
  key: string;
  /** Under the bar: "Jul". */
  label: string;
  /** Under that, where a year starts: "2026". */
  sublabel?: string;
  /** A bar for each of the chart's `series`. Below zero it hangs under the
   * baseline. Empty where nothing is known. */
  values: readonly number[];
  /** Where the curve passes. Null where it isn't known, which breaks it. */
  line?: number | null;
  /** The whole column, heard: "July 2026, 45,000 Nigerian Naira". */
  accessibilityLabel: string;
};

export type BarChartProps = {
  /** In the order they're read, oldest first for months. */
  columns: readonly ChartColumn[];
  /** The chosen column's key; the other bars fade. Null for none. */
  selected: string | null;
  /** A tap on the chosen column again gives null. */
  onSelect: (key: string | null) => void;
  /** What each of a column's values is, in order. One, by default. */
  series?: readonly ChartTone[];
  /** Has a column's bars share one place, for what's above zero and what's
   * below it. Otherwise they stand side by side. */
  stacked?: boolean;
  /** Leaves a sliver at zero, where that's a figure of its own and an empty
   * place would look like one that isn't known. */
  marksZero?: boolean;
  /** Where a dashed line crosses the chart, such as a monthly average. */
  average?: number | null;
  /** A gridline's label: "200k". An empty one leaves no room for them. */
  formatTick: (value: number) => string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

const HEIGHT = 200;
/** A bar too small to draw to scale still shows there's something. */
const LEAST = 2;
/** Wide enough for a month's name, and to tap. Narrower, the chart scrolls. */
const COLUMN = 26;
/** The widest one bar gets. */
const BAR = 36;

/**
 * A bar per month, or a few, tapped to choose one. The bars grow from the baseline as
 * they first show and ease to new values, and the chosen one stands out by
 * fading the others. The figures it stands for belong beside the chart: it
 * says none itself but on its gridlines and to screen readers. A `ChartKey`
 * beside a figure says which bar or line it is.
 *
 * More columns than fit scroll sideways, starting at the last.
 */
export function BarChart({
  columns,
  selected,
  onSelect,
  series = ["lime"],
  stacked = false,
  marksZero = false,
  average = null,
  formatTick,
  testID,
  style,
}: BarChartProps) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const scroll = useRef<ScrollViewInstance>(null);
  const [width, setWidth] = useState(0);
  const scale = chartScale([
    ...columns.flatMap((c) => [...c.values, c.line ?? 0]),
    average ?? 0,
  ]);
  const y = (value: number) =>
    ((scale.max - value) / (scale.max - scale.min)) * HEIGHT;
  const ticks = scale.ticks.map((value) => ({
    value,
    label: formatTick(value),
  }));
  const minWidth = COLUMN * Math.max(1, fontScale);
  const slots = stacked ? 1 : series.length;

  return (
    <View style={[styles.chart, style]} testID={testID}>
      {ticks.some(({ label }) => label) ? (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={styles.axis}
        >
          {/* Makes the axis as wide as its widest label, at any text size.
              All of them, since one digit can be wider than another. */}
          {ticks.map(({ value, label }) => (
            <Text key={value} variant="labelSmall" style={styles.measure}>
              {label}
            </Text>
          ))}
          {ticks.map(({ value, label }) => (
            <View key={value} style={[styles.tick, { top: y(value) }]}>
              <Text variant="labelSmall" tone="secondary" numberOfLines={1}>
                {label}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      <View style={styles.plot}>
        {ticks.map(({ value }) => (
          <View
            key={value}
            style={[
              styles.grid,
              {
                top: y(value),
                backgroundColor:
                  value === 0 ? colors.border.strong : colors.border.default,
              },
            ]}
          />
        ))}
        <ScrollView
          ref={scroll}
          horizontal
          alwaysBounceHorizontal={false}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.columns}
          testID={testID ? `${testID}-scroll` : undefined}
          onContentSizeChange={(contentWidth) => {
            setWidth(contentWidth);
            // The new width reaches the native view a frame later, and it
            // won't scroll past the width it has.
            requestAnimationFrame(() =>
              scroll.current?.scrollToEnd({ animated: false }),
            );
          }}
        >
          {columns.map((column) => {
            const chosen = column.key === selected;
            const bars = column.values.map((value, i) => {
              const below = value < 0;
              const length =
                value === 0 && !marksZero
                  ? 0
                  : Math.max(LEAST, Math.abs(y(value) - y(0)));
              return (
                <Animated.View
                  key={series[i]}
                  style={[
                    styles.bar,
                    below ? styles.hanging : styles.standing,
                    !reduceMotion && grow,
                    !reduceMotion && ease,
                    {
                      backgroundColor: toneColour(colors, series[i]),
                      top: below ? y(0) : y(0) - length,
                      height: length,
                      opacity: selected !== null && !chosen ? 0.4 : 1,
                    },
                  ]}
                  testID={testID ? `${testID}-bar` : undefined}
                />
              );
            });
            return (
              <Pressable
                key={column.key}
                accessibilityRole="button"
                accessibilityLabel={column.accessibilityLabel}
                accessibilityState={{ selected: chosen }}
                onPress={() => {
                  selectionFeedback();
                  onSelect(chosen ? null : column.key);
                }}
                style={[styles.column, { minWidth }]}
                testID={testID ? `${testID}-${column.key}` : undefined}
              >
                <View
                  style={[
                    styles.track,
                    slots > 1 ? styles.several : styles.one,
                    { maxWidth: slots > 1 ? BAR * 1.5 : BAR },
                  ]}
                >
                  {stacked ? (
                    <View style={styles.slot}>{bars}</View>
                  ) : (
                    bars.map((bar) => (
                      <View key={bar.key} style={styles.slot}>
                        {bar}
                      </View>
                    ))
                  )}
                </View>
                <Text
                  variant={chosen ? "labelSmallEmphasized" : "labelSmall"}
                  tone={chosen ? "primary" : "secondary"}
                  numberOfLines={1}
                >
                  {column.label}
                </Text>
                {column.sublabel ? (
                  <Text variant="labelSmall" tone="secondary" numberOfLines={1}>
                    {column.sublabel}
                  </Text>
                ) : null}
              </Pressable>
            );
          })}
          <NetLine columns={columns} width={width} y={y} testID={testID} />
        </ScrollView>
        {average !== null ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.average,
              !reduceMotion && ease,
              { top: y(average) - DASH_HEIGHT / 2 },
            ]}
            testID={testID ? `${testID}-average` : undefined}
          >
            <Dashes />
          </Animated.View>
        ) : null}
      </View>
    </View>
  );
}

/**
 * A thin curve through the columns, over their bars. It fades in once the bars
 * are where they're going.
 */
function NetLine({
  columns,
  width,
  y,
  testID,
}: {
  columns: readonly ChartColumn[];
  width: number;
  y: (value: number) => number;
  testID?: string;
}) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const step = width / columns.length;
  // Runs of columns next to each other that have a place on it.
  const runs: { x: number; y: number }[][] = [[]];
  columns.forEach(({ line }, i) => {
    if (line == null) runs.push([]);
    else runs.at(-1)?.push({ x: (i + 0.5) * step, y: y(line) });
  });
  const path = runs
    .map((run) =>
      // One by itself has nowhere to go, so it's as wide as its bar.
      run.length === 1
        ? curve([
            { x: run[0].x - step / 3, y: run[0].y },
            { x: run[0].x + step / 3, y: run[0].y },
          ])
        : curve(run),
    )
    .join("");
  if (width === 0 || path === "") return null;
  return (
    <Animated.View
      key={path}
      pointerEvents="none"
      style={[styles.line, { width }, !reduceMotion && appear]}
      testID={testID ? `${testID}-line` : undefined}
    >
      <Svg width={width} height={HEIGHT + LINE}>
        <Path
          d={path}
          fill="none"
          stroke={colors.text.primary}
          strokeWidth={LINE}
          strokeLinecap="round"
        />
      </Svg>
    </Animated.View>
  );
}

function toneColour(
  colors: ReturnType<typeof useTheme>["colors"],
  tone: ChartTone = "lime",
): string {
  if (tone === "danger") return colors.status.dangerFill;
  return tone === "slate" ? colors.chart.series[0] : colors.accent.lime;
}

/** Which of a chart's bars, or its line, the figure beside it is. */
export function ChartKey({ mark }: { mark: ChartTone | "line" }) {
  const { colors } = useTheme();
  if (mark !== "line") {
    return (
      <View style={styles.key}>
        <View
          style={[styles.swatch, { backgroundColor: toneColour(colors, mark) }]}
        />
      </View>
    );
  }
  return (
    <View style={styles.key}>
      <Svg width="100%" height={LINE}>
        <Line
          x1="0"
          x2="100%"
          y1={LINE / 2}
          y2={LINE / 2}
          stroke={colors.text.primary}
          strokeWidth={LINE}
        />
      </Svg>
    </View>
  );
}

/** The dashed line a chart draws its average with, for the row that says it. */
export function AverageKey() {
  return (
    <View style={styles.key}>
      <Dashes />
    </View>
  );
}

function Dashes() {
  const { colors } = useTheme();
  return (
    <Svg width="100%" height={DASH_HEIGHT}>
      <Line
        x1="0"
        x2="100%"
        y1={DASH_HEIGHT / 2}
        y2={DASH_HEIGHT / 2}
        stroke={colors.text.primary}
        strokeWidth={DASH_HEIGHT}
        strokeDasharray="5 4"
      />
    </Svg>
  );
}

const DASH_HEIGHT = 1.5;
const LINE = 1.5;

/** On first showing: up (or down) from the baseline. */
const grow: CSSAnimationProperties<ViewStyle> = {
  animationName: {
    from: { transform: [{ scaleY: 0 }] },
    to: { transform: [{ scaleY: 1 }] },
  },
  animationDuration: motion.duration.slow,
  animationTimingFunction: cssEasing.out,
};

/** The line, after the bars have settled. */
const appear: CSSAnimationProperties<ViewStyle> = {
  animationName: { from: { opacity: 0 }, to: { opacity: 1 } },
  animationDuration: motion.duration.base,
  animationDelay: motion.duration.base,
  animationFillMode: "backwards",
  animationTimingFunction: cssEasing.out,
};

/** To new values, or a new scale. */
const ease: CSSTransitionProperties<ViewStyle> = {
  transitionProperty: ["top", "height", "opacity"],
  transitionDuration: motion.duration.base,
  transitionTimingFunction: cssEasing.out,
};

const styles = StyleSheet.create({
  // Room for the top label, which is centred on the highest gridline.
  chart: { flexDirection: "row", gap: space[2], paddingTop: space[2] },
  axis: { alignItems: "flex-end" },
  measure: { opacity: 0, height: 0 },
  // Centred on its gridline at any text size. It has more room than the axis
  // is wide: rounded to pixels, its own width can be a hair too little.
  tick: {
    position: "absolute",
    left: -space[2],
    right: 0,
    alignItems: "flex-end",
    transform: [{ translateY: "-50%" }],
  },
  plot: { flex: 1 },
  grid: {
    position: "absolute",
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth,
  },
  columns: { flexGrow: 1 },
  column: { flex: 1, alignItems: "center" },
  track: {
    height: HEIGHT,
    flexDirection: "row",
    gap: 2,
    marginBottom: space[2],
  },
  one: { width: "62%" },
  several: { width: "76%" },
  slot: { flex: 1 },
  bar: { position: "absolute", left: 0, right: 0 },
  standing: {
    borderTopLeftRadius: radius.xs,
    borderTopRightRadius: radius.xs,
    transformOrigin: "bottom",
  },
  hanging: {
    borderBottomLeftRadius: radius.xs,
    borderBottomRightRadius: radius.xs,
    transformOrigin: "top",
  },
  average: { position: "absolute", left: 0, right: 0 },
  line: { position: "absolute", top: 0, left: 0 },
  key: { width: space[6], justifyContent: "center" },
  swatch: { width: space[3], height: space[3], borderRadius: radius.xs },
});
