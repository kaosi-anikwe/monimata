// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Host, TimePickerDialog } from "@expo/ui/jetpack-compose";

import { useTheme } from "../theme/ThemeProvider";
import { dateToTime, timeToDate } from "./TimeField.types";

type Props = {
  /** "HH:MM" on the 24-hour clock. */
  value: string;
  onChange: (value: string) => void;
  onClose: () => void;
};

/**
 * Material 3's time dialog (clock face, with its keyboard toggle) through
 * `@expo/ui`'s Compose layer, in our surfaces and greens rather than
 * Material's palette. Open while it's rendered.
 */
export function TimeDialog({ value, onChange, onClose }: Props) {
  const { scheme, colors } = useTheme();
  return (
    <Host colorScheme={scheme}>
      <TimePickerDialog
        initialDate={timeToDate(value).toISOString()}
        showVariantToggle
        color={colors.accent.brand}
        elementColors={{
          containerColor: colors.background.sheet,
          clockDialColor: colors.background.subtle,
          clockDialContentColor: colors.text.primary,
          clockDialSelectedContentColor: colors.text.onAccent,
          selectorColor: colors.accent.lime,
          timeSelectorContainerColor: colors.background.subtle,
          timeSelectorContentColor: colors.text.primary,
          timeSelectorSelectedContainerColor: colors.background.brandTint,
          timeSelectorSelectedContentColor: colors.text.brand,
          periodSelectorBorderColor: colors.border.default,
          periodSelectorContainerColor: colors.background.sheet,
          periodSelectorContentColor: colors.text.secondary,
          periodSelectorSelectedContainerColor: colors.background.brandTint,
          periodSelectorSelectedContentColor: colors.text.brand,
        }}
        onDateSelected={(date) => {
          onClose();
          const next = dateToTime(date);
          if (next !== value) onChange(next);
        }}
        onDismissRequest={onClose}
      />
    </Host>
  );
}
