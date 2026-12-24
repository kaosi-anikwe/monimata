import type { Streak } from "@monimata/shared-types";
import { Check } from "@untitledui/icons/Check";
import { Minus } from "@untitledui/icons/Minus";
import { useEffect, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from "react-native-reanimated";

import { Icon, motion, radius, space, Text, useTheme } from "@/ui";

import { dayName, weekInWords } from "../words";

/**
 * This week, Monday to Sunday: a tick for a day that counted, a dash for the
 * free one, and a ring round today until it counts.
 */
export function WeekRow({
  streak,
  arrives = false,
}: {
  streak: Streak;
  /** Today's tick pops in, as it has just been earned. */
  arrives?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={weekInWords(streak)}
      style={styles.week}
      testID="streak-week"
    >
      {streak.week.map(({ day, kind }, i) => {
        const today = day === streak.today;
        const counted = kind === "reviewed" || kind === "quiet";
        const mark = (
          <View
            style={[
              styles.day,
              {
                backgroundColor: counted
                  ? colors.accent.lime
                  : colors.background.track,
              },
              today &&
                !counted && {
                  backgroundColor: undefined,
                  borderWidth: 2,
                  borderColor: colors.accent.lime,
                },
            ]}
          >
            {counted ? (
              <Icon icon={Check} size="sm" tone="onAccent" />
            ) : kind === "free" ? (
              <Icon icon={Minus} size="sm" tone="secondary" />
            ) : null}
          </View>
        );
        return (
          <View key={day} style={styles.column}>
            {today && counted && arrives ? <PopIn>{mark}</PopIn> : mark}
            <Text variant="labelMedium" tone={today ? "primary" : "secondary"}>
              {dayName(i).charAt(0)}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

function PopIn({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();
  const shown = useSharedValue(reduced ? 1 : 0);
  const scale = useSharedValue(reduced ? 1 : 0.6);
  useEffect(() => {
    if (reduced) return;
    shown.set(
      withDelay(WAIT, withTiming(1, { duration: motion.duration.fast })),
    );
    scale.set(
      withDelay(WAIT, withSpring(1, { duration: 450, dampingRatio: 0.5 })),
    );
  }, [shown, scale, reduced]);
  const style = useAnimatedStyle(() => ({
    opacity: shown.get(),
    transform: [{ scale: scale.get() }],
  }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

/** After the number has rolled. */
const WAIT = 700;

const styles = StyleSheet.create({
  week: { flexDirection: "row", justifyContent: "space-between" },
  column: { alignItems: "center", gap: space[1.5], flex: 1 },
  day: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
});
