// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { DateTimePicker } from "@expo/ui/community/datetime-picker";
import { Calendar } from "@untitledui/icons/Calendar";
import { Clock } from "@untitledui/icons/Clock";
import { useState } from "react";
import { Keyboard, StyleSheet, View } from "react-native";

import { useStacked } from "../hooks/useStacked";
import { selectionFeedback } from "../internal/feedback";
import { OpenedPicker } from "../internal/OpenedPicker";
import { useTheme } from "../theme/ThemeProvider";
import { space } from "../tokens";
import { formatDay, parseDay, showDayShort } from "./DateField.types";
import type { DateTimeFieldProps } from "./DateTimeField.types";
import { SelectField } from "./TextField";
import { dateToTime, formatTime, timeToDate } from "./TimeField.types";

export type { DateTimeFieldProps } from "./DateTimeField.types";

/**
 * When something happened: its date and its time, side by side. iOS: each
 * opens SwiftUI's picker under both, where it has the full width. Android
 * (`DateTimeField.android.tsx`): Material's date and time dialogs.
 */
export function DateTimeField({
  day,
  time,
  onChangeDay,
  onChangeTime,
  maximumDate,
  error,
  testID,
}: DateTimeFieldProps) {
  const { scheme, colors } = useTheme();
  const stacked = useStacked();
  const [open, setOpen] = useState<"date" | "time" | null>(null);
  const toggle = (which: "date" | "time") => {
    selectionFeedback();
    // Its room is the picker's now.
    Keyboard.dismiss();
    setOpen((now) => (now === which ? null : which));
  };
  return (
    <View style={styles.stack}>
      <View style={[styles.fields, stacked && styles.stacked]}>
        <View style={stacked ? undefined : styles.date}>
          <SelectField
            label="Date"
            value={showDayShort(day)}
            icon={Calendar}
            onPress={() => toggle("date")}
            testID={testID}
          />
        </View>
        <View style={stacked ? undefined : styles.time}>
          <SelectField
            label="Time"
            value={formatTime(time)}
            icon={Clock}
            error={error}
            onPress={() => toggle("time")}
            testID={testID ? `${testID}-time` : undefined}
          />
        </View>
      </View>
      {open === "date" ? (
        <OpenedPicker key="date">
          <DateTimePicker
            mode="date"
            display="inline"
            value={parseDay(day)}
            maximumDate={maximumDate}
            testID={testID ? `${testID}-picker` : undefined}
            onValueChange={(_event, date) => onChangeDay(formatDay(date))}
            accentColor={colors.text.brand}
            themeVariant={scheme}
          />
        </OpenedPicker>
      ) : open === "time" ? (
        <OpenedPicker key="time">
          <DateTimePicker
            mode="time"
            display="spinner"
            value={timeToDate(time)}
            testID={testID ? `${testID}-picker` : undefined}
            onValueChange={(_event, date) => onChangeTime(dateToTime(date))}
            accentColor={colors.text.brand}
            themeVariant={scheme}
          />
        </OpenedPicker>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space[2] },
  fields: { flexDirection: "row", gap: space[3] },
  stacked: { flexDirection: "column" },
  date: { flex: 5 },
  time: { flex: 4 },
});
