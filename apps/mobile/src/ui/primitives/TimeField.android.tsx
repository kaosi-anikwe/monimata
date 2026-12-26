// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useState } from "react";
import { StyleSheet } from "react-native";

import { FeedbackPressable } from "../internal/FeedbackPressable";
import { selectionFeedback } from "../internal/feedback";
import { useTheme } from "../theme/ThemeProvider";
import { radius, sizes, space } from "../tokens";
import { Text } from "./Text";
import { TimeDialog } from "./TimeDialog.android";
import { formatTime, type TimeFieldProps } from "./TimeField.types";

export type { TimeFieldProps } from "./TimeField.types";

/** Android: the time as a pill, which opens Material 3's time dialog. */
export function TimeField({
  value,
  onChange,
  accessibilityLabel,
  disabled = false,
  testID,
}: TimeFieldProps) {
  const { colors } = useTheme();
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
        <Text variant="labelLarge">{formatTime(value)}</Text>
      </FeedbackPressable>
      {open ? (
        <TimeDialog
          value={value}
          onChange={onChange}
          onClose={() => setOpen(false)}
        />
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
