import type { Streak } from "@monimata/shared-types";
import { CheckCircle } from "@untitledui/icons/CheckCircle";
import { Inbox01 } from "@untitledui/icons/Inbox01";
import { Umbrella01 } from "@untitledui/icons/Umbrella01";
import { StyleSheet, View } from "react-native";

import {
  Button,
  Icon,
  ListGroup,
  ListRow,
  Sheet,
  space,
  Text,
  type UntitledIcon,
} from "@/ui";

import { freeDay, inWords } from "../words";
import { Flame } from "./Flame";
import { LitFlame } from "./LitFlame";
import { WeekRow } from "./WeekRow";

const RULES: readonly { icon: UntitledIcon; text: string }[] = [
  {
    icon: CheckCircle,
    text: "Review one transaction and the day counts, however many are waiting.",
  },
  {
    icon: Inbox01,
    text: "While your streak is running, a day with nothing to review counts by itself.",
  },
  {
    icon: Umbrella01,
    text: "You get one free day a week. Miss another and your streak starts again.",
  },
];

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
  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      footer={
        <Button
          label={celebrates ? "Got it" : "Done"}
          onPress={onDismiss}
          testID="streak-done"
        />
      }
      testID="streak-sheet"
    >
      <View style={styles.body}>
        <View style={styles.head}>
          {celebrates ? (
            <LitFlame size={72} />
          ) : (
            <Flame size={72} lit={streak.days > 0} />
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
          {RULES.map(({ icon, text }) => (
            <View key={text} style={styles.rule}>
              <Icon icon={icon} size="md" tone="secondary" />
              <Text variant="bodyMedium" tone="secondary" style={styles.text}>
                {text}
              </Text>
            </View>
          ))}
        </View>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: space[6] },
  head: { alignItems: "center", gap: space[3], paddingTop: space[2] },
  center: { textAlign: "center" },
  rules: { gap: space[4] },
  rule: { flexDirection: "row", gap: space[3] },
  text: { flex: 1 },
});
