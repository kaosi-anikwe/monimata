// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { DateTimePicker } from "@expo/ui/community/datetime-picker";
import { Calendar } from "@untitledui/icons/Calendar";
import { useState } from "react";
import { Keyboard, StyleSheet, View } from "react-native";

import { OpenedPicker } from "../internal/OpenedPicker";
import { useTheme } from "../theme/ThemeProvider";
import { space } from "../tokens";
import {
  formatDay,
  parseDay,
  showDay,
  showDayShort,
  type DateFieldProps,
} from "./DateField.types";
import { ClearDate } from "./DateFieldClear";
import { SelectField } from "./TextField";

export type { DateFieldProps } from "./DateField.types";

/**
 * A calendar date in a field (Figma's "Needed By"). iOS: tapping the field
 * opens SwiftUI's calendar under it, as in the Settings app. Android
 * (`DateField.android.tsx`): Material's date dialog.
 */
export function DateField({
  label,
  value,
  onChange,
  placeholder = "Pick a date",
  minimumDate,
  maximumDate,
  optional = false,
  error,
  short = false,
  testID,
}: DateFieldProps) {
  const { scheme, colors } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.stack}>
      <SelectField
        label={label}
        value={
          value ? (short ? showDayShort(value) : showDay(value)) : undefined
        }
        placeholder={placeholder}
        icon={Calendar}
        error={error}
        onPress={() => {
          Keyboard.dismiss();
          setOpen((o) => !o);
        }}
        testID={testID}
      />
      {open ? (
        <OpenedPicker>
          <DateTimePicker
            mode="date"
            display="inline"
            value={value ? parseDay(value) : (minimumDate ?? new Date())}
            minimumDate={minimumDate}
            maximumDate={maximumDate}
            onValueChange={(_event, date) => onChange(formatDay(date))}
            accentColor={colors.text.brand}
            themeVariant={scheme}
          />
        </OpenedPicker>
      ) : null}
      {optional && value ? (
        <ClearDate
          onPress={() => {
            setOpen(false);
            onChange(null);
          }}
          testID={testID ? `${testID}-clear` : undefined}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space[2] },
});
