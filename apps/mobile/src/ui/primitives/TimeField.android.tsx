import { Host, TimePickerDialog } from "@expo/ui/jetpack-compose";
import { useState } from "react";
import { StyleSheet } from "react-native";

import { FeedbackPressable } from "../internal/FeedbackPressable";
import { selectionFeedback } from "../internal/feedback";
import { useTheme } from "../theme/ThemeProvider";
import { radius, sizes, space } from "../tokens";
import { Text } from "./Text";
import {
  dateToTime,
  formatTime,
  timeToDate,
  type TimeFieldProps,
} from "./TimeField.types";

export type { TimeFieldProps } from "./TimeField.types";

/**
 * Android: the time as a pill, which opens Material 3's time dialog (clock
 * face, with its keyboard toggle) through `@expo/ui`'s Compose layer, in
 * our surfaces and greens rather than Material's palette.
 */
export function TimeField({
  value,
  onChange,
  accessibilityLabel,
  disabled = false,
  testID,
}: TimeFieldProps) {
  const { scheme, colors } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <>
      <FeedbackPressable
        accessibilityRole="button"
        accessibilityLabel={`${accessibilityLabel}, ${formatTime(value)}`}
        accessibilityHint="Opens a clock to change it"
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={() => {
          selectionFeedback();
          setOpen(true);
        }}
        testID={testID}
        style={[
          styles.pill,
          { backgroundColor: colors.background.subtle },
          disabled && styles.disabled,
        ]}
      >
        <Text variant="bodyStrong">{formatTime(value)}</Text>
      </FeedbackPressable>
      {open ? (
        <Host colorScheme={scheme}>
          <TimePickerDialog
            initialDate={timeToDate(value).toISOString()}
            showVariantToggle
            // Our surfaces and greens in place of Material's own palette.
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
              setOpen(false);
              const next = dateToTime(date);
              if (next !== value) onChange(next);
            }}
            onDismissRequest={() => setOpen(false)}
          />
        </Host>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  pill: {
    minHeight: sizes.button.xs,
    paddingHorizontal: space[3],
    borderRadius: radius.sm,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  disabled: { opacity: 0.4 },
});
