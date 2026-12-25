import type { Streak } from "@monimata/shared-types";
import { useEffect, useRef } from "react";
import { AccessibilityInfo, Pressable, StyleSheet, View } from "react-native";
import Animated, {
  FadeOut,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import {
  easing,
  motion,
  radius,
  space,
  successFeedback,
  Text,
  useTheme,
} from "@/ui";

import { afterNumber, inWords, milestoneLine, startsToday } from "../words";
import { CountUp } from "./CountUp";
import { LitFlame } from "./LitFlame";

/**
 * The day's first review: the Streak shows for a moment over the snackbar that
 * says what the answer did, clear of what the next card asks. A tap opens it.
 */
export function StreakMoment({
  streak,
  above,
  onPress,
  onOver,
}: {
  streak: Streak;
  /** How far up the snackbar sits: over the screen's buttons. */
  above: number;
  onPress: () => void;
  onOver: () => void;
}) {
  const { colors } = useTheme();
  const words = inWords(streak);
  const over = useRef(onOver);
  useEffect(() => {
    over.current = onOver;
  });
  useEffect(() => {
    successFeedback();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let gone = false;
    void AccessibilityInfo.isScreenReaderEnabled().then((reading) => {
      if (gone) return;
      if (reading) AccessibilityInfo.announceForAccessibility(words);
      timer = setTimeout(() => over.current(), reading ? 2 * STAYS : STAYS);
    });
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [words]);
  const still = useReducedMotion();
  const shown = useSharedValue(0);
  useEffect(() => {
    shown.set(
      withTiming(1, {
        duration: motion.duration.base,
        easing: easing.out,
        // With reduce motion on it still fades in, without the rise.
        reduceMotion: ReduceMotion.Never,
      }),
    );
  }, [shown]);
  const rise = useAnimatedStyle(() => ({
    opacity: shown.get(),
    transform: [{ translateY: still ? 0 : RISE * (1 - shown.get()) }],
  }));
  return (
    <Animated.View
      exiting={FadeOut.duration(motion.duration.fast)}
      style={[styles.place, { bottom: above + SNACKBAR }, rise]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={words}
        accessibilityHint="Shows how your streak works"
        onPress={onPress}
        style={[styles.pill, { backgroundColor: colors.background.inverse }]}
        testID="streak-moment"
      >
        <LitFlame size={36} grand={milestoneLine(streak) !== null} />
        {startsToday(streak) ? (
          <Text variant="titleMedium" tone="onInverse">
            {words}
          </Text>
        ) : (
          <View style={styles.words}>
            <CountUp
              to={streak.days}
              rolls
              variant="titleMedium"
              tone="onInverse"
            />
            <Text variant="titleMedium" tone="onInverse">
              {afterNumber(streak)}
            </Text>
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

/** Long enough to see the number change, short enough not to be in the way. */
const STAYS = 2600;
const RISE = space[6];
/** Room for a snackbar of two lines, and the gaps around it. */
const SNACKBAR = 84;

const styles = StyleSheet.create({
  place: {
    position: "absolute",
    left: 0,
    right: 0,
    alignItems: "center",
    pointerEvents: "box-none",
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[2],
    minHeight: 56,
    paddingLeft: space[4],
    paddingRight: space[5],
    borderRadius: radius.full,
  },
  words: { flexDirection: "row", gap: space[1] },
});
