// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Streak } from "@monimata/shared-types";
import type { Ref } from "react";
import { StyleSheet, View, type HostInstance } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import { motion, space, Text } from "@/ui";

import { afterNumber, inWords, milestoneLine, startsToday } from "../words";
import { CountUp } from "./CountUp";
import { LitFlame } from "./LitFlame";
import { WeekRow } from "./WeekRow";

/** Review is done, and so is today: the Streak's full celebration. */
export function StreakFinish({
  streak,
  earned,
  first,
}: {
  streak: Streak;
  /** Today was counted just now, so the number rolls on to it. */
  earned: boolean;
  /** What a screen reader reads first: how many days. */
  first?: Ref<HostInstance>;
}) {
  const starts = startsToday(streak);
  return (
    <View style={styles.finish} testID="streak-finish">
      <LitFlame size={112} grand={milestoneLine(streak) !== null} />
      <View style={styles.words}>
        <View
          ref={first}
          accessible
          accessibilityRole="header"
          style={styles.number}
        >
          {starts ? (
            <Text variant="headlineSmall" style={styles.center}>
              {inWords(streak)}
            </Text>
          ) : (
            <>
              <CountUp
                to={streak.days}
                rolls={earned}
                variant="displayMedium"
              />
              <Text variant="titleLarge">{afterNumber(streak)}</Text>
            </>
          )}
        </View>
        <Text tone="secondary" style={styles.center}>
          {milestoneLine(streak) ?? "You're all caught up."}
        </Text>
      </View>
      <Animated.View
        entering={FadeIn.duration(motion.duration.slow).delay(200)}
        style={styles.week}
      >
        <WeekRow streak={streak} arrives={earned} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  finish: { alignSelf: "stretch", alignItems: "center", gap: space[6] },
  words: { alignItems: "center", gap: space[2] },
  number: { alignItems: "center" },
  center: { textAlign: "center" },
  week: { alignSelf: "stretch", maxWidth: 400 },
});
