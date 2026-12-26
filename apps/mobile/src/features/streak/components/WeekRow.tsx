// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Streak, StreakWeekDay } from "@monimata/shared-types";
import { Check } from "@untitledui/icons/Check";
import { Minus } from "@untitledui/icons/Minus";
import { Umbrella01 } from "@untitledui/icons/Umbrella01";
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

import {
  Icon,
  motion,
  radius,
  space,
  Text,
  useTheme,
  type UntitledIcon,
} from "@/ui";

import { dayName, weekInWords } from "../words";

/**
 * What a day did: a tick when they reviewed, a dash when there was nothing to
 * review, an umbrella for the free one, and a ring round today until then.
 * The sheet's rules explain each with the same mark.
 */
export function DayMark({
  kind,
  today = false,
}: {
  kind: StreakWeekDay["kind"];
  today?: boolean;
}) {
  const { colors } = useTheme();
  const icon = kind ? MARKS[kind] : undefined;
  const counted = kind === "reviewed";
  return (
    <View
      style={[
        styles.day,
        today && kind === null
          ? { borderWidth: 2, borderColor: colors.accent.lime }
          : {
              backgroundColor: counted
                ? colors.accent.lime
                : colors.background.track,
            },
      ]}
    >
      {icon ? (
        <Icon icon={icon} size="sm" tone={counted ? "onAccent" : "secondary"} />
      ) : null}
    </View>
  );
}

const MARKS: Partial<Record<NonNullable<StreakWeekDay["kind"]>, UntitledIcon>> =
  { reviewed: Check, quiet: Minus, free: Umbrella01 };

/** This week, Monday to Sunday. */
export function WeekRow({
  streak,
  arrives = false,
}: {
  streak: Streak;
  /** Today's tick pops in, as it has just been earned. */
  arrives?: boolean;
}) {
  return (
    <View
      accessible
      accessibilityLabel={weekInWords(streak)}
      style={styles.week}
      testID="streak-week"
    >
      {streak.week.map(({ day, kind }, i) => {
        const today = day === streak.today;
        const mark = <DayMark kind={kind} today={today} />;
        return (
          <View key={day} style={styles.column}>
            {today && kind === "reviewed" && arrives ? (
              <PopIn>{mark}</PopIn>
            ) : (
              mark
            )}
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
