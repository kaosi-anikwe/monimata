import { useEffect, useRef } from "react";
import {
  StyleSheet,
  type GestureResponderEvent,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from "react-native-reanimated";

import { FeedbackPressable } from "../internal/FeedbackPressable";
import { hitSlopFor, impactFeedback } from "../internal/feedback";
import { easing } from "../internal/motion";
import { useTheme } from "../theme/ThemeProvider";
import { motion, radius, sizes } from "../tokens";
import { Icon, type UntitledIcon } from "./Icon";

export type IconButtonProps = {
  icon: UntitledIcon;
  /** Required: the button has no visible text. Say what the dot means in it ("Nudges, 3 unread"). */
  accessibilityLabel: string;
  onPress?: (event: GestureResponderEvent) => void;
  disabled?: boolean;
  /** A small dot on the button's corner: something new behind it. */
  dot?: boolean;
  /**
   * Changing it rings the icon once, to draw the eye to something that just
   * arrived (the bell, when a nudge comes in). Not on first render.
   */
  ringKey?: number | string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

const DOT = 9;
// Degrees, swinging out and settling: a bell being struck.
const RING = [-16, 13, -9, 5, 0];

/** Round outlined icon button (bell, ⋯ in the Plan header). */
export function IconButton({
  icon,
  accessibilityLabel,
  onPress,
  disabled = false,
  dot = false,
  ringKey,
  testID,
  style,
}: IconButtonProps) {
  const { colors } = useTheme();
  const shown = useSharedValue(dot ? 1 : 0);
  const angle = useSharedValue(0);
  const firstRing = useRef(ringKey);

  useEffect(() => {
    // Pops in with a little overshoot; leaves quickly, without one.
    shown.set(
      withTiming(dot ? 1 : 0, {
        duration: dot ? motion.duration.base : motion.duration.fast,
        easing: dot ? easing.overshoot : easing.out,
      }),
    );
  }, [dot, shown]);

  useEffect(() => {
    if (ringKey === firstRing.current) return;
    firstRing.current = ringKey;
    angle.set(
      withSequence(
        ...RING.map((to, i) =>
          withTiming(to, {
            duration: i === 0 ? 70 : 110,
            easing: easing.inOut,
          }),
        ),
      ),
    );
  }, [ringKey, angle]);

  const dotStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, shown.get() * 2),
    transform: [{ scale: shown.get() }],
  }));
  const iconStyle = useAnimatedStyle(() => ({
    // Swings from the top, where a bell hangs.
    transformOrigin: "50% 10%",
    transform: [{ rotate: `${angle.get()}deg` }],
  }));

  return (
    <FeedbackPressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={hitSlopFor(sizes.iconButton)}
      onPress={(event) => {
        impactFeedback();
        onPress?.(event);
      }}
      testID={testID}
      style={[
        styles.base,
        {
          backgroundColor: colors.background.card,
          borderColor: colors.border.default,
        },
        style,
      ]}
    >
      <Animated.View style={iconStyle}>
        <Icon icon={icon} size="md" />
      </Animated.View>
      <Animated.View
        pointerEvents="none"
        testID={testID ? `${testID}-dot` : undefined}
        style={[
          styles.dot,
          {
            backgroundColor: colors.status.dangerFill,
            borderColor: colors.background.card,
          },
          dotStyle,
        ]}
      />
    </FeedbackPressable>
  );
}

const styles = StyleSheet.create({
  base: {
    width: sizes.iconButton,
    height: sizes.iconButton,
    borderRadius: radius.full,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  dot: {
    position: "absolute",
    top: 6,
    right: 7,
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
    borderWidth: 1.5,
  },
});
