import type { Streak } from "@monimata/shared-types";
import { useEffect, useRef } from "react";
import { AccessibilityInfo, Pressable, StyleSheet, View } from "react-native";
import Animated, {
  FadeInUp,
  FadeOut,
  ReduceMotion,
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

import { afterNumber, inWords, startsToday } from "../words";
import { CountUp } from "./CountUp";
import { LitFlame } from "./LitFlame";

/**
 * The day's first review: the Streak goes up at the top of the screen for a
 * moment, out of the way of the next answer. A tap opens it.
 */
export function StreakMoment({
  streak,
  onPress,
  onOver,
}: {
  streak: Streak;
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
  return (
    <Animated.View
      entering={FadeInUp.duration(motion.duration.base)
        .easing(easing.out)
        .reduceMotion(ReduceMotion.System)}
      exiting={FadeOut.duration(motion.duration.fast)}
      style={styles.place}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={words}
        accessibilityHint="Shows how your streak works"
        onPress={onPress}
        style={[styles.pill, { backgroundColor: colors.background.inverse }]}
        testID="streak-moment"
      >
        <LitFlame size={36} grand={streak.milestone !== null} />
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

const styles = StyleSheet.create({
  place: {
    position: "absolute",
    top: space[2],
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
