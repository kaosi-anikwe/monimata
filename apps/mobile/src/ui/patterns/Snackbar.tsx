// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { createContext, useContext, useEffect, useRef } from "react";
import { AccessibilityInfo, Pressable, StyleSheet, View } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
  type EntryExitAnimationFunction,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

import {
  messageText,
  useAmountsHidden,
  type AmountMessage,
} from "@/lib/preferences/amounts";

import { easing } from "../internal/motion";
import { FAB_CLEARANCE } from "../primitives/Fab.types";
import { Text } from "../primitives/Text";
import { useTheme } from "../theme/ThemeProvider";
import { layout, motion, radius, space } from "../tokens";

export type SnackbarProps = {
  /**
   * What just happened ("Assigned ₦20,000.00 to Rent"). A function when it
   * says an amount, so it follows the hide-amounts setting.
   */
  message: AmountMessage;
  /** One action, such as Undo. */
  action?: { label: string; onPress: () => void };
  /** Its time is up, or its action was taken: stop rendering it. */
  onHide: () => void;
  /** How long it stays, in ms. Longer with a screen reader. */
  duration?: number;
  testID?: string;
};

// Long enough to read and reach Undo; Undo is also in the screen's menu.
const DURATION = 4000;
/** With a screen reader: time to hear it out, and to find its action. */
const READING = 2;
const FINDING = 20000;
/** How far it rises from: about its own height, from behind the tab bar. */
const RISE = 64;
/** Over a floating button it grows from this size, in place, as Material's. */
const GROW = 0.8;
/** Material's fast spatial spring, for that. */
const GROW_SPRING = { stiffness: 1400, damping: 67, mass: 1 } as const;
/** A drag this far down, or a flick, dismisses it. */
const SWIPE = 24;
const FLICK = 500;

/** Whether a floating button is under it, which it mustn't pass in front of. */
const AboveFabContext = createContext(false);

/**
 * Material's snackbar, a short message that holds a few seconds. From the
 * bottom edge it moves as YNAB's does, rising and fading in, then gliding
 * back down. Above a floating button it fades in where it sits, growing a
 * little, and goes the same way. A swipe down or a tap on the message dismisses it early, and
 * screen readers hear the message. Render it while there's something to
 * say; give it a new `key` for each message so the timer restarts.
 */
export function Snackbar({
  message: said,
  action,
  onHide,
  duration = DURATION,
  testID,
}: SnackbarProps) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const inPlace = useContext(AboveFabContext);
  const hidden = useAmountsHidden((state) => state.hidden);
  const message = messageText(said, hidden);
  const acts = action !== undefined;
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
        reading ? (acts ? FINDING : duration * READING) : duration,
      );
    });
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [message, duration, acts]);

  // A swipe moves it with the finger, then it slides away on its own; the
  // exit animation then has nothing left to do.
  const drag = useSharedValue(0);
  const fade = useSharedValue(1);
  const swiped = useSharedValue(false);
  const dismiss = () => hide.current();
  const pan = usePanGesture({
    activeOffsetY: 8,
    failOffsetX: [-16, 16],
    onUpdate: (event) => {
      "worklet";
      drag.set(Math.max(0, event.translationY));
    },
    onDeactivate: (event) => {
      "worklet";
      if (drag.get() > SWIPE || event.velocityY > FLICK) {
        swiped.set(true);
        const out = { duration: motion.duration.fast, easing: easing.out };
        drag.set(withTiming(drag.get() + RISE, out));
        fade.set(
          withTiming(0, out, (done) => {
            if (done) scheduleOnRN(dismiss);
          }),
        );
      } else {
        drag.set(withSpring(0, { velocity: event.velocityY }));
      }
    },
  });
  const dragged = useAnimatedStyle(() => ({
    opacity: fade.get(),
    transform: [{ translateY: drag.get() }],
  }));

  const entering: EntryExitAnimationFunction = () => {
    "worklet";
    if (inPlace) {
      return {
        initialValues: {
          opacity: 0,
          transform: [{ scale: reduceMotion ? 1 : GROW }],
        },
        animations: {
          opacity: withTiming(1, { duration: motion.duration.fast }),
          transform: [{ scale: withSpring(1, GROW_SPRING) }],
        },
      };
    }
    const rise = reduceMotion ? 0 : RISE;
    return {
      initialValues: { opacity: 0, transform: [{ translateY: rise }] },
      animations: {
        opacity: withTiming(1, { duration: motion.duration.fast }),
        transform: [
          {
            translateY: withTiming(0, {
              duration: motion.duration.base,
              easing: easing.out,
            }),
          },
        ],
      },
    };
  };
  const exiting: EntryExitAnimationFunction = () => {
    "worklet";
    if (inPlace && !swiped.get()) {
      const fast = { duration: motion.duration.fast };
      return {
        initialValues: { opacity: 1, transform: [{ scale: 1 }] },
        animations: {
          opacity: withTiming(0, fast),
          transform: [{ scale: withTiming(reduceMotion ? 1 : GROW, fast) }],
        },
      };
    }
    const sink = reduceMotion || swiped.get() ? 0 : RISE;
    const out = { duration: motion.duration.base, easing: easing.out };
    return {
      initialValues: {
        opacity: swiped.get() ? 0 : 1,
        transform: [{ translateY: 0 }],
      },
      animations: {
        opacity: withTiming(0, out),
        transform: [{ translateY: withTiming(sink, out) }],
      },
    };
  };

  return (
    <Animated.View entering={entering} exiting={exiting} testID={testID}>
      <GestureDetector gesture={pan}>
        <Animated.View
          style={[
            styles.bar,
            { backgroundColor: colors.background.inverse },
            dragged,
          ]}
        >
          <Pressable
            accessible={false}
            onPress={() => onHide()}
            style={styles.message}
            testID={testID ? `${testID}-message` : undefined}
          >
            <Text variant="bodyMedium" tone="onInverse">
              {message}
            </Text>
          </Pressable>
          {action ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                action.onPress();
                onHide();
              }}
              hitSlop={space[2]}
              style={({ pressed }) => [
                styles.action,
                pressed && styles.pressed,
              ]}
              testID={testID ? `${testID}-action` : undefined}
            >
              <Text variant="labelLarge" tone="inverseAction">
                {action.label}
              </Text>
            </Pressable>
          ) : null}
        </Animated.View>
      </GestureDetector>
    </Animated.View>
  );
}

/** Room for a snackbar of two lines, and the gaps around it. */
export const SNACKBAR_ROOM = 84;

type SnackbarPlace = {
  /** The screen has a floating button: the message sits above it. */
  aboveFab?: boolean;
  /** The height of the buttons along the bottom edge, which it sits above. */
  above?: number;
};

/** How far above the bottom edge a screen's snackbar sits. */
export function useSnackbarBottom({ aboveFab, above }: SnackbarPlace): number {
  // The tabs already keep clear of the system's bar at the bottom.
  const { bottom } = useSafeAreaInsets();
  return aboveFab ? FAB_CLEARANCE : (above ?? bottom + space[4]);
}

/** Where a screen puts its snackbar: pinned above the bottom edge. */
export function SnackbarSlot({
  children,
  aboveFab = false,
  above,
}: SnackbarPlace & { children?: React.ReactNode }) {
  const bottom = useSnackbarBottom({ aboveFab, above });
  return (
    <View pointerEvents="box-none" style={[styles.slot, { bottom }]}>
      <AboveFabContext.Provider value={aboveFab}>
        {children}
      </AboveFabContext.Provider>
    </View>
  );
}

const styles = StyleSheet.create({
  slot: {
    position: "absolute",
    left: layout.screenPadding,
    right: layout.screenPadding,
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
