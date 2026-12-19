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
  withSpring,
} from "react-native-reanimated";

import { selectionFeedback } from "../internal/feedback";
import { useTheme } from "../theme/ThemeProvider";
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

/**
 * Branded segmented control (Categories / Spotlight, Outflow / Incoming).
 * Equal-width segments; the lime indicator springs to the selected one.
 */
export function SegmentedPill<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
  testID,
  style,
}: SegmentedPillProps<T>) {
  const { colors } = useTheme();
  const index = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  const width = useSharedValue(0);
  const position = useSharedValue(index);

  useEffect(() => {
    // Clamped: an overshoot would push the indicator past the track ends.
    position.value = withSpring(index, {
      ...motion.spring,
      overshootClamping: true,
    });
  }, [index, position]);

  const indicator = useAnimatedStyle(() => {
    const segment = width.value / options.length;
    return {
      width: segment,
      transform: [{ translateX: position.value * segment }],
      opacity: width.value > 0 ? 1 : 0,
    };
  });

  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      style={[
        styles.track,
        {
          backgroundColor: colors.background.card,
          borderColor: colors.border.default,
        },
        style,
      ]}
    >
      <View
        style={styles.inner}
        onLayout={(e) => (width.value = e.nativeEvent.layout.width)}
      >
        <Animated.View
          style={[
            styles.indicator,
            { backgroundColor: colors.accent.lime },
            indicator,
          ]}
        />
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
              <Text
                variant={selected ? "captionStrong" : "caption"}
                tone={selected ? "onAccent" : "secondary"}
                numberOfLines={1}
              >
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    minHeight: sizes.segmented,
    borderRadius: radius.full,
    borderWidth: 1,
    padding: INSET - 1,
  },
  inner: { flex: 1, flexDirection: "row" },
  indicator: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    borderRadius: radius.full,
  },
  segment: {
    flex: 1,
    minHeight: sizes.chip,
    paddingHorizontal: INSET * 3,
    alignItems: "center",
    justifyContent: "center",
  },
});
