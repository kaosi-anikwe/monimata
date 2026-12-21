import { useEffect, useRef } from "react";
import { AccessibilityInfo, Pressable, StyleSheet, View } from "react-native";
import Animated, {
  FadeOutDown,
  SlideInDown,
  useReducedMotion,
} from "react-native-reanimated";

import { easing } from "../internal/motion";
import { Text } from "../primitives/Text";
import { useTheme } from "../theme/ThemeProvider";
import { layout, motion, radius, space } from "../tokens";

export type SnackbarProps = {
  /** What just happened ("Assigned ₦20,000.00 to Rent"). */
  message: string;
  /** One action, such as Undo. */
  action?: { label: string; onPress: () => void };
  /** Its time is up, or its action was taken: stop rendering it. */
  onHide: () => void;
  /** How long it stays, in ms. Screen readers get it twice as long. */
  duration?: number;
  testID?: string;
};

const DURATION = 6000;

/**
 * Material's snackbar: a short message at the bottom of the screen, with
 * one action, gone after a few seconds. It slides up and fades out, and
 * screen readers hear the message. Render it while there's something to
 * say; give it a new `key` for each message so the timer restarts.
 */
export function Snackbar({
  message,
  action,
  onHide,
  duration = DURATION,
  testID,
}: SnackbarProps) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  // The latest onHide, so a parent passing a new function each render
  // doesn't restart the timer.
  const hide = useRef(onHide);
  useEffect(() => {
    hide.current = onHide;
  });

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;
    void AccessibilityInfo.isScreenReaderEnabled().then((reading) => {
      if (cancelled) return;
      if (reading) AccessibilityInfo.announceForAccessibility(message);
      timer = setTimeout(
        () => hide.current(),
        reading ? duration * 2 : duration,
      );
    });
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [message, duration]);

  return (
    <Animated.View
      entering={
        reduceMotion
          ? undefined
          : SlideInDown.duration(motion.duration.base).easing(easing.out)
      }
      exiting={FadeOutDown.duration(motion.duration.fast)}
      style={[styles.bar, { backgroundColor: colors.background.inverse }]}
      testID={testID}
    >
      <Text variant="bodyMedium" tone="onInverse" style={styles.message}>
        {message}
      </Text>
      {action ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            action.onPress();
            onHide();
          }}
          hitSlop={space[2]}
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}
          testID={testID ? `${testID}-action` : undefined}
        >
          <Text variant="labelLarge" tone="inverseAction">
            {action.label}
          </Text>
        </Pressable>
      ) : null}
    </Animated.View>
  );
}

/** Where a screen puts its snackbar: pinned above the bottom edge. */
export function SnackbarSlot({ children }: { children?: React.ReactNode }) {
  return (
    <View pointerEvents="box-none" style={styles.slot}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  slot: {
    position: "absolute",
    left: layout.screenPadding,
    right: layout.screenPadding,
    bottom: space[4],
  },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    minHeight: 48,
    paddingVertical: space[3],
    paddingLeft: space[4],
    paddingRight: space[3],
    borderRadius: radius.md,
    borderCurve: "continuous",
  },
  message: { flex: 1 },
  action: { paddingHorizontal: space[2], paddingVertical: space[1] },
  pressed: { opacity: 0.6 },
});
