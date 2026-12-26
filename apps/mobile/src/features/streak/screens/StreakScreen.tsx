// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The Streak on a dev page, until Profile has a place for it: the user's own,
 * and each celebration to look at whenever, since the real ones come once a
 * day.
 */
import type { Streak, StreakWeekDay } from "@monimata/shared-types";
import { Stack } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";

import {
  Card,
  layout,
  ListGroup,
  ListRow,
  space,
  stackHeader,
  Text,
  useTheme,
} from "@/ui";

import { useStreak } from "../api/streak";
import { StreakFinish } from "../components/StreakFinish";
import { StreakMoment } from "../components/StreakMoment";
import { StreakSheet } from "../components/StreakSheet";
import { inWords } from "../words";

const KINDS: readonly StreakWeekDay["kind"][] = [
  "reviewed",
  "quiet",
  "free",
  "reviewed",
  "reviewed",
  null,
  null,
];

/** A made-up Streak, reviewed today, a Friday. */
function sample(days: number): Streak {
  return {
    today: "2026-12-11",
    days,
    best: Math.max(days, 20),
    reviewed_today: true,
    week: KINDS.map((kind, i) => ({
      day: `2026-12-${String(7 + i).padStart(2, "0")}`,
      kind: days === 1 && i < 4 ? null : kind,
    })),
  };
}

const first: Streak = { ...sample(1), best: 1 };

const none: Streak = {
  ...sample(0),
  best: 0,
  reviewed_today: false,
  week: sample(1).week.map(({ day }) => ({ day, kind: null })),
};

type Showing =
  | { what: "sheet"; streak: Streak; celebrates: boolean }
  | { what: "moment" | "finish"; streak: Streak };

const MOMENTS: readonly { title: string; show: Showing }[] = [
  {
    title: "The first review ever",
    show: { what: "sheet", streak: first, celebrates: true },
  },
  {
    title: "The first review of the day",
    show: { what: "moment", streak: sample(12) },
  },
  {
    title: "A new streak starts",
    show: { what: "moment", streak: sample(1) },
  },
  {
    title: "Day 30, on the first review",
    show: { what: "moment", streak: sample(30) },
  },
  {
    title: "Review finished",
    show: { what: "finish", streak: sample(12) },
  },
  {
    title: "Review finished on day 30",
    show: { what: "finish", streak: sample(30) },
  },
  {
    title: "Review finished on the first day",
    show: { what: "finish", streak: sample(1) },
  },
  {
    title: "No streak",
    show: { what: "sheet", streak: none, celebrates: false },
  },
];

export function StreakScreen() {
  const { colors } = useTheme();
  const mine = useStreak().data;
  // Counts up, so the same one plays again.
  const [play, setPlay] = useState(0);
  const [showing, setShowing] = useState<Showing | null>(null);
  const [open, setOpen] = useState(false);
  const show = (next: Showing) => {
    setPlay((n) => n + 1);
    setShowing(next);
    setOpen(next.what === "sheet");
  };
  return (
    <View
      style={[styles.screen, { backgroundColor: colors.background.screen }]}
    >
      <Stack.Screen options={stackHeader(colors, "Streak")} />
      <ScrollView contentContainerStyle={styles.content}>
        {showing?.what === "finish" ? (
          <Card style={styles.finish}>
            <StreakFinish key={play} streak={showing.streak} earned />
          </Card>
        ) : null}
        <ListGroup title="Yours">
          <ListRow
            title={mine ? inWords(mine) : "Not loaded"}
            accessory={mine ? "chevron" : undefined}
            onPress={
              mine
                ? () => show({ what: "sheet", streak: mine, celebrates: false })
                : undefined
            }
            testID="streak-mine"
          />
        </ListGroup>
        <ListGroup title="What it shows, and when">
          {MOMENTS.map((moment) => (
            <ListRow
              key={moment.title}
              title={moment.title}
              onPress={() => show(moment.show)}
            />
          ))}
        </ListGroup>
        <Text variant="bodyMedium" tone="secondary">
          These are made up, except yours.
        </Text>
      </ScrollView>
      {showing?.what === "moment" ? (
        <StreakMoment
          key={play}
          streak={showing.streak}
          above={ABOVE}
          onPress={() =>
            show({ what: "sheet", streak: showing.streak, celebrates: false })
          }
          onOver={() => setShowing(null)}
        />
      ) : null}
      {showing?.what === "sheet" ? (
        <StreakSheet
          key={play}
          streak={showing.streak}
          celebrates={showing.celebrates}
          isPresented={open}
          onDismiss={() => setOpen(false)}
        />
      ) : null}
    </View>
  );
}

/** About where it sits in Review, over its buttons. */
const ABOVE = 84;

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: layout.screenPadding, gap: layout.sectionGap },
  finish: { paddingVertical: space[8] },
});
