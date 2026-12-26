// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { FeedbackPressable } from "../internal/FeedbackPressable";
import { hitSlopFor, selectionFeedback } from "../internal/feedback";
import { useTheme } from "../theme/ThemeProvider";
import { radius, sizes, space } from "../tokens";
import { Icon, type UntitledIcon } from "./Icon";
import { Text } from "./Text";

export type ChipProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
  /** Category or option emoji, shown before the label. */
  emoji?: string;
  /** Icon shown before the label (filter views). */
  icon?: UntitledIcon;
  /** Count shown after the label in a round badge (filter views). */
  count?: number;
  /** `radio` inside single-select groups, `checkbox` inside multi-select groups. */
  role?: "radio" | "checkbox" | "button";
  /**
   * `fill`: lime when selected (filters, pickers). `tint`: the onboarding's
   * larger choice chip, brand tint and a lime border when selected, like
   * `OptionRow`.
   */
  appearance?: "fill" | "tint";
  disabled?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/** Selectable pill: lime fill (or brand tint) when selected, outlined otherwise. */
export function Chip({
  label,
  selected,
  onPress,
  emoji,
  icon,
  count,
  role = "button",
  appearance = "fill",
  disabled = false,
  testID,
  style,
}: ChipProps) {
  const { colors } = useTheme();
  const tint = appearance === "tint";
  const tone = selected ? (tint ? "primary" : "onAccent") : "secondary";
  return (
    <FeedbackPressable
      accessibilityRole={role}
      accessibilityLabel={count === undefined ? label : `${label}, ${count}`}
      accessibilityState={
        role === "button"
          ? { selected, disabled }
          : { checked: selected, disabled }
      }
      disabled={disabled}
      hitSlop={hitSlopFor(tint ? sizes.chipLarge : sizes.chip)}
      onPress={() => {
        selectionFeedback();
        onPress();
      }}
      testID={testID}
      style={[
        styles.base,
        tint && styles.tint,
        selected
          ? tint
            ? {
                backgroundColor: colors.background.brandTint,
                borderColor: colors.border.selected,
              }
            : {
                backgroundColor: colors.accent.lime,
                borderColor: colors.accent.lime,
              }
          : {
              backgroundColor: colors.background.card,
              borderColor: colors.border.default,
            },
        style,
      ]}
    >
      <View style={[styles.content, tint && styles.tintContent]}>
        {emoji ? <Text variant="bodyMedium">{emoji}</Text> : null}
        {icon ? <Icon icon={icon} size="sm" tone={tone} /> : null}
        <Text variant="labelLarge" tone={tone}>
          {label}
        </Text>
        {count !== undefined ? (
          <View
            style={[
              styles.count,
              {
                backgroundColor:
                  selected && !tint
                    ? colors.background.card
                    : colors.background.subtle,
              },
            ]}
          >
            <Text variant="labelMedium" tone="primary">
              {count}
            </Text>
          </View>
        ) : null}
      </View>
    </FeedbackPressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: sizes.chip,
    borderRadius: radius.full,
    borderWidth: 1,
    paddingHorizontal: space[3],
    alignSelf: "flex-start",
    justifyContent: "center",
  },
  tint: { minHeight: sizes.chipLarge, paddingHorizontal: space[3] },
  content: { flexDirection: "row", alignItems: "center", gap: space[1] },
  tintContent: { gap: space[1.5] },
  count: {
    minWidth: sizes.icon.lg,
    minHeight: sizes.icon.lg,
    paddingHorizontal: space[1.5],
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: space[1],
  },
});
