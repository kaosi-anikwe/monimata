// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { ChevronRight } from "@untitledui/icons/ChevronRight";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View, type ViewStyle } from "react-native";
import Animated, {
  useReducedMotion,
  type CSSTransitionProperties,
} from "react-native-reanimated";

import { useMoneyText } from "@/lib/money/useMoneyText";
import {
  Amount,
  Card,
  HideAmounts,
  Icon,
  Text,
  cssEasing,
  motion,
  radius,
  selectionFeedback,
  space,
  useTheme,
} from "@/ui";

import type { Slice } from "../split";

type Props = {
  netWorth: number;
  currency: string;
  /** Null when there's nothing to compare: the card shows the total only. */
  slices: readonly Slice[] | null;
  selected: string | null;
  onSelect: (key: string | null) => void;
  /** Opens net worth over time. */
  onOpen: () => void;
};

/**
 * Net worth and how it's spread across accounts: one bar, a segment
 * per account, largest first. The account list below is its legend. The
 * segments grow in from the left the first time the card shows. The figure
 * leads to how it got there.
 */
export function NetWorthCard({
  netWorth,
  currency,
  slices,
  selected,
  onSelect,
  onOpen,
}: Props) {
  const { spoken } = useMoneyText(currency);
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  // Zero widths for the first frame, so the transition grows them in.
  const [grown, setGrown] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setGrown(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  const picked = slices?.find((s) => s.key === selected) ?? null;

  return (
    <Card padded style={styles.card} testID="net-worth">
      <View style={styles.top}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Net worth, ${spoken(netWorth)}`}
          accessibilityHint="Shows it over time"
          onPress={onOpen}
          style={({ pressed }) => [styles.figure, pressed && styles.pressed]}
          testID="net-worth-open"
        >
          <View style={styles.label}>
            <Text variant="bodyMedium" tone="secondary">
              Net worth
            </Text>
            <Icon icon={ChevronRight} size="xs" tone="secondary" />
          </View>
          <Amount
            amount={netWorth}
            currency={currency}
            variant="headlineSmall"
            tone={netWorth < 0 ? "danger" : "primary"}
            testID="net-worth-amount"
          />
        </Pressable>
        <HideAmounts style={styles.eye} />
      </View>
      {slices ? (
        <>
          <View style={styles.bar} testID="net-worth-bar">
            {slices.map((slice) => {
              const dimmed = selected !== null && selected !== slice.key;
              return (
                <Animated.View
                  key={slice.key}
                  style={[
                    !reduceMotion && growTransition,
                    { flexGrow: grown || reduceMotion ? slice.share : 0 },
                  ]}
                >
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${slice.name}, ${Math.round(slice.share * 100)}%`}
                    accessibilityState={{ selected: selected === slice.key }}
                    onPress={() => {
                      selectionFeedback();
                      onSelect(selected === slice.key ? null : slice.key);
                    }}
                    hitSlop={{ top: space[4], bottom: space[4] }}
                    style={styles.flex}
                    testID={`net-worth-segment-${slice.key}`}
                  >
                    <Animated.View
                      style={[
                        styles.segment,
                        !reduceMotion && fadeTransition,
                        {
                          backgroundColor: segmentColour(colors, slice.colour),
                          opacity: dimmed ? 0.3 : 1,
                        },
                      ]}
                    />
                  </Pressable>
                </Animated.View>
              );
            })}
          </View>
          <Text
            variant="bodyMedium"
            tone="secondary"
            accessibilityLiveRegion="polite"
            testID="net-worth-picked"
          >
            {picked
              ? `${picked.name} · ${Math.round(picked.share * 100)}%`
              : "Tap the bar to see each account's share"}
          </Text>
        </>
      ) : null}
    </Card>
  );
}

/** A segment's colour: the chart series, "Others" in its last, grey. */
export function segmentColour(
  colors: ReturnType<typeof useTheme>["colors"],
  index: number,
): string {
  const series = colors.chart.series;
  return series[Math.min(index, series.length - 1)];
}

const growTransition: CSSTransitionProperties<ViewStyle> = {
  transitionProperty: "flexGrow",
  transitionDuration: motion.duration.slow,
  transitionTimingFunction: cssEasing.out,
};

const fadeTransition: CSSTransitionProperties<ViewStyle> = {
  transitionProperty: "opacity",
  transitionDuration: motion.duration.fast,
  transitionTimingFunction: cssEasing.out,
};

const BAR = 12;

const styles = StyleSheet.create({
  card: { gap: space[3] },
  top: { flexDirection: "row", alignItems: "flex-end", gap: space[2] },
  label: { flexDirection: "row", alignItems: "center", gap: space[1] },
  // Level with the figure, not with the label over it.
  eye: { marginBottom: space[1.5] },
  pressed: { opacity: 0.6 },
  figure: { flexShrink: 1, gap: space[1] },
  bar: {
    flexDirection: "row",
    height: BAR,
    gap: 2,
    borderRadius: radius.full,
    overflow: "hidden",
  },
  flex: { flex: 1 },
  segment: { flex: 1, borderRadius: 2 },
});
