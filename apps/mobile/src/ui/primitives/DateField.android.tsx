// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { DatePickerDialog, Host } from "@expo/ui/jetpack-compose";
import { Calendar } from "@untitledui/icons/Calendar";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { useTheme } from "../theme/ThemeProvider";
import { space } from "../tokens";
import { ClearDate } from "./DateFieldClear";
import {
  formatDay,
  parseDay,
  showDay,
  showDayShort,
  type DateFieldProps,
} from "./DateField.types";
import { SelectField } from "./TextField";

export type { DateFieldProps } from "./DateField.types";

/**
 * Android: the field opens Material 3's date dialog through `@expo/ui`'s
 * Compose layer, in our surfaces and greens rather than Material's palette.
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
  const start =
    value ??
    (minimumDate && minimumDate > new Date() ? formatDay(minimumDate) : null);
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
        onPress={() => setOpen(true)}
        testID={testID}
      />
      {optional && value ? (
        <ClearDate
          onPress={() => onChange(null)}
          testID={testID ? `${testID}-clear` : undefined}
        />
      ) : null}
      {open ? (
        <Host colorScheme={scheme}>
          <DatePickerDialog
            // Compose reads the date in UTC: noon keeps it on the right day.
            // With none picked, it opens on the first day that can be.
            initialDate={start ? `${start}T12:00:00.000Z` : null}
            selectableDates={
              minimumDate || maximumDate
                ? { start: minimumDate, end: maximumDate }
                : undefined
            }
            color={colors.accent.brand}
            elementColors={{
              containerColor: colors.background.sheet,
              titleContentColor: colors.text.secondary,
              headlineContentColor: colors.text.primary,
              weekdayContentColor: colors.text.secondary,
              subheadContentColor: colors.text.secondary,
              navigationContentColor: colors.text.primary,
              yearContentColor: colors.text.primary,
              currentYearContentColor: colors.text.brand,
              selectedYearContentColor: colors.text.onAccent,
              selectedYearContainerColor: colors.accent.lime,
              dayContentColor: colors.text.primary,
              disabledDayContentColor: colors.border.strong,
              selectedDayContentColor: colors.text.onAccent,
              selectedDayContainerColor: colors.accent.lime,
              todayContentColor: colors.text.brand,
              todayDateBorderColor: colors.accent.brand,
              dividerColor: colors.border.default,
            }}
            onDateSelected={(date) => {
              setOpen(false);
              onChange(formatDay(utcDay(date)));
            }}
            onDismissRequest={() => setOpen(false)}
          />
        </Host>
      ) : null}
    </View>
  );
}

/** Compose hands back midnight UTC of the picked day: that day, on the phone's clock. */
function utcDay(date: Date): Date {
  return parseDay(
    `${date.getUTCFullYear()}-${date.getUTCMonth() + 1}-${date.getUTCDate()}`,
  );
}

const styles = StyleSheet.create({
  stack: { gap: space[2] },
});
