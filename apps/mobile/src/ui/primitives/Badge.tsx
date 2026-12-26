// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { useTheme } from "../theme/ThemeProvider";
import { radius, sizes, space, type ColorTokens } from "../tokens";
import { Text, type TextTone } from "./Text";

export type BadgeTone = "neutral" | "positive" | "warning" | "danger";

export type BadgeProps = {
  label: string;
  tone?: BadgeTone;
  style?: StyleProp<ViewStyle>;
};

const spec: Record<
  BadgeTone,
  { bg: (c: ColorTokens) => string; text: TextTone }
> = {
  neutral: { bg: (c) => c.background.subtle, text: "secondary" },
  positive: { bg: (c) => c.status.positiveTint, text: "positive" },
  warning: { bg: (c) => c.status.warningTint, text: "warning" },
  danger: { bg: (c) => c.status.dangerTint, text: "danger" },
};

/** Small tinted pill for counts and statuses ("40", "Overspent"). */
export function Badge({ label, tone = "neutral", style }: BadgeProps) {
  const { colors } = useTheme();
  return (
    <View
      style={[styles.base, { backgroundColor: spec[tone].bg(colors) }, style]}
    >
      <Text variant="labelMedium" tone={spec[tone].text}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: sizes.badge,
    paddingHorizontal: space[2],
    borderRadius: radius.full,
    alignSelf: "flex-start",
    alignItems: "center",
    justifyContent: "center",
  },
});
