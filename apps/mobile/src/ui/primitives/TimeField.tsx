// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { DateTimePicker } from "@expo/ui/community/datetime-picker";

import { useTheme } from "../theme/ThemeProvider";
import { dateToTime, timeToDate, type TimeFieldProps } from "./TimeField.types";

export type { TimeFieldProps } from "./TimeField.types";

/**
 * A time of day. iOS: SwiftUI's compact time picker, the grey pill that
 * opens the wheel in place, as in the Settings app. Android
 * (`TimeField.android.tsx`): the time as a pill that opens Material's time
 * dialog.
 */
export function TimeField({
  value,
  onChange,
  disabled,
  testID,
}: TimeFieldProps) {
  const { scheme, colors } = useTheme();
  return (
    <DateTimePicker
      mode="time"
      display="compact"
      value={timeToDate(value)}
      onValueChange={(_event, date) => {
        const next = dateToTime(date);
        if (next !== value) onChange(next);
      }}
      accentColor={colors.text.brand}
      themeVariant={scheme}
      disabled={disabled}
      // VoiceOver reads the picker's own time; the row's title, beside it,
      // says what it sets (`accessibilityLabel` is for Android's pill).
      testID={testID}
    />
  );
}
