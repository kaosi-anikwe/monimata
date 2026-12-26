// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useEffect } from "react";
import {
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { selectionFeedback } from "../internal/feedback";
import { easing } from "../internal/motion";
import { PillSurface } from "../internal/PillSurface";
import { motion, radius, sizes } from "../tokens";
import { Text } from "./Text";

export type SegmentedOption<T extends string> = { value: T; label: string };

export type SegmentedPillProps<T extends string> = {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Names the group for screen readers, e.g. "Plan view". */
  accessibilityLabel: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

const INSET = (sizes.segmented - sizes.chip) / 2;

/** At the largest text sizes a label shrinks a little before it's cut off.
 * Both copies are given the same width, so they shrink alike. */
const oneLine = {
  numberOfLines: 1,
  adjustsFontSizeToFit: true,
  minimumFontScale: 0.7,
} as const;

/**
 * Branded segmented control (Categories / Spotlight, Outflow / Incoming).
 * Equal-width segments; the lime indicator slides to the selected one. On iOS
 * both are liquid glass (`PillSurface`).
 *
 * The indicator clips a dark copy of the labels, counter-shifted so they line
 * up with the grey labels underneath. Text therefore changes colour exactly
 * where the pill is, frame by frame, instead of flipping before it arrives.
 */
export function SegmentedPill<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
  testID,
  style,
}: SegmentedPillProps<T>) {
  const index = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  const width = useSharedValue(0);
  const position = useSharedValue(index);

  useEffect(() => {
    // A tap, not a drag, so timing rather than a spring. The default
    // reduceMotion (System) makes it jump when Reduce Motion is on.
    position.set(
      withTiming(index, {
        duration: motion.duration.base,
        easing: easing.inOut,
      }),
    );
  }, [index, position]);

  const indicator = useAnimatedStyle(() => {
    const segment = width.get() / options.length;
    return {
      width: segment,
      transform: [{ translateX: position.get() * segment }],
      opacity: width.get() > 0 ? 1 : 0,
    };
  });

  const selectedLabels = useAnimatedStyle(() => {
    const segment = width.get() / options.length;
    return {
      width: width.get(),
      transform: [{ translateX: -position.get() * segment }],
    };
  });

  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      style={[styles.track, style]}
    >
      <PillSurface part="track" />
      <View
        style={styles.inner}
        onLayout={(e) => width.set(e.nativeEvent.layout.width)}
      >
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="tab"
              accessibilityLabel={option.label}
              accessibilityState={{ selected }}
              onPress={() => {
                if (selected) return;
                selectionFeedback();
                onChange(option.value);
              }}
              style={styles.segment}
            >
              <Text variant="labelLarge" tone="secondary" {...oneLine}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
        <Animated.View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[styles.indicator, indicator]}
        >
          <PillSurface part="selected" />
          <Animated.View style={[styles.selectedLabels, selectedLabels]}>
            {options.map((option) => (
              <View key={option.value} style={styles.segment}>
                <Text variant="labelLarge" tone="onAccent" {...oneLine}>
                  {option.label}
                </Text>
              </View>
            ))}
          </Animated.View>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    minHeight: sizes.segmented,
    borderRadius: radius.full,
    padding: INSET,
  },
  // A height of its own, not `flex`: measured in a row without one, Android
  // shrinks the labels to nothing at large text sizes.
  inner: { minHeight: sizes.chip, flexDirection: "row" },
  indicator: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    borderRadius: radius.full,
    overflow: "hidden",
  },
  selectedLabels: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    flexDirection: "row",
  },
  segment: {
    flex: 1,
    minHeight: sizes.chip,
    paddingHorizontal: INSET * 3,
    alignItems: "center",
    justifyContent: "center",
  },
});
