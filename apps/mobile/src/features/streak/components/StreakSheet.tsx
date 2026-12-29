// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Streak } from "@monimata/shared-types";
import { ScrollView, StyleSheet, View } from "react-native";

import {
  Button,
  ListGroup,
  ListRow,
  Sheet,
  sheetScroll,
  space,
  Text,
  useStacked,
} from "@/ui";

import { freeDay, inWords } from "../words";
import { Flame } from "./Flame";
import { LitFlame } from "./LitFlame";
import { DayMark, WeekRow } from "./WeekRow";

const RULES = [
  {
    kind: "reviewed",
    text: "Review, add or edit a transaction each day to build your streak.",
  },
  {
    kind: "quiet",
    text: "With bank alerts on, a day with nothing to review keeps your streak as it is.",
  },
  {
    kind: "free",
    text: "You get one free day a week. Miss another and your streak starts again.",
  },
] as const;

/** The Streak: how many days, this week, the best one, and how it works. */
export function StreakSheet({
  streak,
  celebrates = false,
  isPresented,
  onDismiss,
}: {
  streak: Streak;
  /** It has just been earned, and opened by itself to explain it. */
  celebrates?: boolean;
  isPresented: boolean;
  onDismiss: () => void;
}) {
  const free = freeDay(streak);
  // More than a screenful at large text, so there it scrolls over the button.
  const tall = useStacked();
  const body = (
    <View style={styles.body}>
      <View style={styles.head}>
        {celebrates ? (
          <LitFlame size={72} />
        ) : (
          <Flame size={72} lit={streak.reviewed_today} />
        )}
        <Text
          variant="headlineSmall"
          accessibilityRole="header"
          style={styles.center}
        >
          {inWords(streak)}
        </Text>
      </View>
      <WeekRow streak={streak} arrives={celebrates} />
      {streak.best > 1 ? (
        <ListGroup>
          <ListRow
            title="Best streak"
            trailing={<Text variant="bodyLarge">{streak.best} days</Text>}
          />
          <ListRow
            title="This week's free day"
            trailing={
              <Text variant="bodyLarge">
                {free ? `Used on ${free}` : "Not used"}
              </Text>
            }
          />
        </ListGroup>
      ) : null}
      <View style={styles.rules}>
        {RULES.map(({ kind, text }) => (
          <View key={text} style={styles.rule}>
            <DayMark kind={kind} />
            <Text variant="bodyMedium" tone="secondary" style={styles.text}>
              {text}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      size={tall ? "tall" : "fit"}
      footer={
        <Button
          label={celebrates ? "Got it" : "Done"}
          onPress={onDismiss}
          testID="streak-done"
        />
      }
      testID="streak-sheet"
    >
      {tall ? (
        <ScrollView
          style={[styles.fill, sheetScroll.view]}
          contentContainerStyle={sheetScroll.content}
        >
          {body}
        </ScrollView>
      ) : (
        body
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  body: { gap: space[6] },
  head: { alignItems: "center", gap: space[3], paddingTop: space[2] },
  center: { textAlign: "center" },
  rules: { gap: space[4] },
  rule: { flexDirection: "row", alignItems: "center", gap: space[3] },
  text: { flex: 1 },
});
