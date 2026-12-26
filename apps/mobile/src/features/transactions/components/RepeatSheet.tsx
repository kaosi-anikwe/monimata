// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { RepeatPayload } from "@monimata/shared-types";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";

import {
  Button,
  DateField,
  ListGroup,
  ListRow,
  Sheet,
  Text,
  motion,
  selectionFeedback,
  space,
} from "@/ui";

import { FREQUENCIES, nextDue, shortDay } from "../repeats";

type Props = {
  isPresented: boolean;
  onDismiss: () => void;
  repeat: RepeatPayload | null;
  /** The transaction's day, "YYYY-MM-DD", which the schedule counts from. */
  day: string;
  /** When the next one is due while the frequency stays as it is. */
  due?: string;
  action: string;
  onSave: (repeat: RepeatPayload | null) => void;
  saving?: boolean;
  error?: string | null;
};

/** How often a transaction repeats and when it ends. Give it a new `key` each
 * time it opens, so it starts from what's saved. */
export function RepeatSheet({
  isPresented,
  onDismiss,
  repeat,
  day,
  due,
  action,
  onSave,
  saving = false,
  error,
}: Props) {
  const [frequency, setFrequency] = useState(repeat?.frequency ?? null);
  const [endsOn, setEndsOn] = useState(repeat?.ends_on ?? null);
  const next = frequency
    ? due && frequency === repeat?.frequency
      ? due
      : nextDue(frequency, day)
    : null;
  const tooSoon = !!next && !!endsOn && endsOn < next;
  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      title="Repeats"
      footer={
        <>
          {error ? (
            <Text tone="danger" accessibilityLiveRegion="polite">
              {error}
            </Text>
          ) : null}
          <Button
            label={action}
            disabled={tooSoon}
            loading={saving}
            onPress={() =>
              onSave(frequency ? { frequency, ends_on: endsOn } : null)
            }
            testID="repeat-save"
          />
        </>
      }
      testID="repeat-sheet"
    >
      <View style={styles.body}>
        <ListGroup>
          {[{ value: null, label: "Never" }, ...FREQUENCIES].map((option) => (
            <ListRow
              key={option.label}
              title={option.label}
              accessory={option.value === frequency ? "check" : undefined}
              onPress={() => {
                selectionFeedback();
                setFrequency(option.value);
              }}
              testID={`repeat-${option.value ?? "never"}`}
            />
          ))}
        </ListGroup>
        {next ? (
          <Animated.View
            entering={FadeIn.duration(motion.duration.base)}
            exiting={FadeOut.duration(motion.duration.fast)}
            style={styles.body}
          >
            <DateField
              label="Ends"
              value={endsOn}
              onChange={setEndsOn}
              placeholder="Never"
              minimumDate={dateOf(next)}
              optional
              error={
                tooSoon
                  ? `The next one is on ${shortDay(next)}. Choose that day or later.`
                  : undefined
              }
              testID="repeat-ends"
            />
            <Text variant="bodySmall" tone="secondary">
              The next one is added on {shortDay(next)}. Each copies the one
              before it, so a new amount or category carries on.
            </Text>
          </Animated.View>
        ) : null}
      </View>
    </Sheet>
  );
}

function dateOf(day: string): Date {
  const [year = 1970, month = 1, date = 1] = day.split("-").map(Number);
  return new Date(year, month - 1, date);
}

const styles = StyleSheet.create({ body: { gap: space[3] } });
