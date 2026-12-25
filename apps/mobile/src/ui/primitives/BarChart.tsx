import { useRef } from "react";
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
import Svg, { Line } from "react-native-svg";

import { chartScale } from "../internal/chartScale";
import { selectionFeedback } from "../internal/feedback";
import { cssEasing } from "../internal/motion";
import { useTheme } from "../theme/ThemeProvider";
import { motion, radius, space } from "../tokens";
import { Text } from "./Text";

export type ChartColumn = {
  key: string;
  /** Under the bar: "Jul". */
  label: string;
  /** Under that, where a year starts: "2026". */
  sublabel?: string;
  /** Below zero hangs under the baseline. */
  value: number;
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

/**
 * A bar per month, tapped to choose one. The bars grow from the baseline as
 * they first show and ease to new values, and the chosen one stands out by
 * fading the others. The figures it stands for belong beside the chart: it
 * says none itself but on its gridlines and to screen readers.
 *
 * More columns than fit scroll sideways, starting at the last.
 */
export function BarChart({
  columns,
  selected,
  onSelect,
  average = null,
  formatTick,
  testID,
  style,
}: BarChartProps) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const scroll = useRef<ScrollViewInstance>(null);
  const scale = chartScale([...columns.map((c) => c.value), average ?? 0]);
  const y = (value: number) =>
    ((scale.max - value) / (scale.max - scale.min)) * HEIGHT;
  const ticks = scale.ticks.map((value) => ({
    value,
    label: formatTick(value),
  }));
  const minWidth = COLUMN * Math.max(1, fontScale);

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
          onContentSizeChange={() => {
            // The new width reaches the native view a frame later, and it
            // won't scroll past the width it has.
            requestAnimationFrame(() =>
              scroll.current?.scrollToEnd({ animated: false }),
            );
          }}
        >
          {columns.map((column) => {
            const chosen = column.key === selected;
            const below = column.value < 0;
            const length =
              column.value === 0
                ? 0
                : Math.max(LEAST, Math.abs(y(column.value) - y(0)));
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
                <View style={styles.track}>
                  <Animated.View
                    style={[
                      styles.bar,
                      below ? styles.hanging : styles.standing,
                      !reduceMotion && grow,
                      !reduceMotion && ease,
                      {
                        backgroundColor: colors.accent.lime,
                        top: below ? y(0) : y(0) - length,
                        height: length,
                        opacity: selected !== null && !chosen ? 0.4 : 1,
                      },
                    ]}
                    testID={testID ? `${testID}-bar` : undefined}
                  />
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

/** On first showing: up (or down) from the baseline. */
const grow: CSSAnimationProperties<ViewStyle> = {
  animationName: {
    from: { transform: [{ scaleY: 0 }] },
    to: { transform: [{ scaleY: 1 }] },
  },
  animationDuration: motion.duration.slow,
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
    alignSelf: "stretch",
    alignItems: "center",
    marginBottom: space[2],
  },
  bar: { position: "absolute", width: "62%", maxWidth: 36 },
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
  key: { width: space[6], justifyContent: "center" },
});
