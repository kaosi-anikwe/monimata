import { Trash01 } from "@untitledui/icons/Trash01";
import { useState, type ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { impactFeedback } from "../internal/feedback";
import { easing } from "../internal/motion";
import { Icon } from "../primitives/Icon";
import { Text } from "../primitives/Text";
import { useTheme } from "../theme/ThemeProvider";
import { layout, motion, space } from "../tokens";

export type SwipeToDismissProps = {
  children: ReactNode;
  /** The row was swiped away. Remove it from the list. */
  onDismiss: () => void;
  /** What a swipe does, shown behind the row and read as its action ("Dismiss"). */
  label?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/** Share of the row's width past which letting go dismisses it. */
const THRESHOLD = 0.4;
/** A flick this fast (points a second) dismisses from any distance. */
const FLICK = 900;
const SETTLE = { damping: 22, stiffness: 260, mass: 0.8 };

/**
 * A row that a full horizontal swipe takes away (no undo, so it takes
 * a deliberate swipe, not a tap). The row follows the finger in either
 * direction; behind it, the action fades in and its icon grows until the
 * swipe is far enough, with a tap of haptics there. Letting go short of it
 * springs the row back. Screen readers get the same as a "Dismiss" action.
 *
 * The list collapses the gap the row leaves (a layout transition on the
 * list), so this only slides it off.
 *
 * It's made for edge-to-edge rows: the action fills the full width, so put
 * it in a list without side padding and let the row pad its own content by
 * `layout.screenPadding`.
 */
export function SwipeToDismiss({
  children,
  onDismiss,
  label = "Dismiss",
  testID,
  style,
}: SwipeToDismissProps) {
  const { colors } = useTheme();
  const offset = useSharedValue(0);
  const width = useSharedValue(0);
  const armed = useSharedValue(false);
  const [gone, setGone] = useState(false);

  const finish = () => {
    setGone(true);
    onDismiss();
  };
  const arm = () => impactFeedback();

  const pan = usePanGesture({
    // Horizontal only: a vertical drag scrolls the list.
    activeOffsetX: [-14, 14],
    failOffsetY: [-12, 12],
    onUpdate: (event) => {
      "worklet";
      offset.set(event.translationX);
      const past = Math.abs(event.translationX) > width.get() * THRESHOLD;
      if (past !== armed.get()) {
        armed.set(past);
        if (past) scheduleOnRN(arm);
      }
    },
    onDeactivate: (event) => {
      "worklet";
      const distance = Math.abs(offset.get());
      const sameWay = Math.sign(event.velocityX) === Math.sign(offset.get());
      const flicked = sameWay && Math.abs(event.velocityX) > FLICK;
      armed.set(false);
      if (width.get() > 0 && (distance > width.get() * THRESHOLD || flicked)) {
        const direction = Math.sign(offset.get()) || 1;
        offset.set(
          withTiming(
            direction * width.get(),
            { duration: motion.duration.base, easing: easing.out },
            (done) => {
              if (done) scheduleOnRN(finish);
            },
          ),
        );
      } else {
        offset.set(withSpring(0, { ...SETTLE, velocity: event.velocityX }));
      }
    },
  });

  const row = useAnimatedStyle(() => ({
    transform: [{ translateX: offset.get() }],
  }));
  const behind = useAnimatedStyle(() => {
    const progress =
      width.get() > 0 ? Math.abs(offset.get()) / (width.get() * THRESHOLD) : 0;
    return {
      opacity: interpolate(progress, [0, 0.4, 1], [0, 0.6, 1], "clamp"),
      flexDirection: offset.get() < 0 ? "row-reverse" : "row",
    };
  });
  const icon = useAnimatedStyle(() => {
    const progress =
      width.get() > 0 ? Math.abs(offset.get()) / (width.get() * THRESHOLD) : 0;
    return {
      transform: [
        { scale: interpolate(progress, [0, 1, 1.2], [0.6, 1, 1.15], "clamp") },
      ],
    };
  });

  return (
    <View
      style={style}
      testID={testID}
      onLayout={(e) => width.set(e.nativeEvent.layout.width)}
      accessibilityActions={[{ name: "dismiss", label }]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === "dismiss" && !gone) finish();
      }}
    >
      <Animated.View
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
        style={[
          StyleSheet.absoluteFill,
          styles.behind,
          { backgroundColor: colors.status.dangerFill },
          behind,
        ]}
      >
        <Animated.View style={icon}>
          <Icon icon={Trash01} size="md" color={colors.text.onDanger} />
        </Animated.View>
        <Text variant="labelLarge" style={{ color: colors.text.onDanger }}>
          {label}
        </Text>
      </Animated.View>
      <GestureDetector gesture={pan}>
        <Animated.View
          // Opaque, so the red shows only where the row has moved away.
          style={[{ backgroundColor: colors.background.screen }, row]}
        >
          {children}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  behind: {
    alignItems: "center",
    gap: space[2],
    paddingHorizontal: layout.screenPadding,
  },
});
