// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useState } from "react";
import { Keyboard, StyleSheet, View } from "react-native";

import { FeedbackPressable } from "../internal/FeedbackPressable";
import { OpenedPicker } from "../internal/OpenedPicker";
import { selectionFeedback } from "../internal/feedback";
import { Text } from "../primitives/Text";
import { useTheme } from "../theme/ThemeProvider";
import { radius, sizes, space } from "../tokens";
import { ChoiceValue } from "./ChoiceMenu";
import { SettingRow } from "./SettingRow";

const COLUMNS = 7;

export type ChoiceGridRowProps<T extends string> = {
  title: string;
  description?: string;
  value: T;
  /** `short` is what the grid shows, when `label` is too long for it. */
  options: readonly { value: T; label: string; short?: string }[];
  onChange: (value: T) => void;
  testID?: string;
};

/**
 * A settings row whose choices open under it as a grid, for more of them than
 * a `ChoiceMenu` holds: a menu of a month's days fills the screen, and opens
 * at the first whichever is chosen. Seven to a row; the last takes the rest
 * of its own.
 */
export function ChoiceGridRow<T extends string>({
  title,
  description,
  value,
  options,
  onChange,
  testID,
}: ChoiceGridRowProps<T>) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const chosen = options.find((option) => option.value === value);
  const rows = Array.from(
    { length: Math.ceil(options.length / COLUMNS) },
    (_, row) => options.slice(row * COLUMNS, (row + 1) * COLUMNS),
  );
  return (
    <View>
      <FeedbackPressable
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${chosen?.label ?? ""}`}
        accessibilityHint={description}
        accessibilityState={{ expanded: open }}
        pressedScale={1}
        pressedOpacity={0.7}
        onPress={() => {
          Keyboard.dismiss();
          setOpen((o) => !o);
        }}
        testID={testID}
      >
        <SettingRow
          title={title}
          description={description}
          control={<ChoiceValue label={chosen?.label} />}
        />
      </FeedbackPressable>
      {open ? (
        <OpenedPicker>
          <View accessibilityRole="radiogroup" accessibilityLabel={title}>
            {rows.map((row, index) => (
              <View key={index} style={styles.row}>
                {row.map((option) => {
                  const selected = option.value === value;
                  const rest =
                    option === options.at(-1) ? COLUMNS - row.length : 0;
                  return (
                    <FeedbackPressable
                      key={option.value}
                      accessibilityRole="radio"
                      accessibilityLabel={option.label}
                      accessibilityState={{ checked: selected }}
                      onPress={() => {
                        selectionFeedback();
                        setOpen(false);
                        onChange(option.value);
                      }}
                      style={[
                        styles.cell,
                        { width: `${((1 + rest) / COLUMNS) * 100}%` },
                      ]}
                    >
                      <View
                        style={[
                          styles.option,
                          rest > 0 && styles.wide,
                          selected && { backgroundColor: colors.accent.lime },
                        ]}
                      >
                        <Text
                          variant="labelLarge"
                          tone={selected ? "onAccent" : "primary"}
                        >
                          {option.short ?? option.label}
                        </Text>
                      </View>
                    </FeedbackPressable>
                  );
                })}
              </View>
            ))}
          </View>
        </OpenedPicker>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row" },
  cell: {
    minHeight: sizes.touchTarget,
    alignItems: "center",
    justifyContent: "center",
  },
  option: {
    minWidth: sizes.button.md,
    minHeight: sizes.button.md,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  wide: { paddingHorizontal: space[4] },
});
