// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Ref } from "react";
import {
  Text as RNText,
  type HostInstance,
  type TextProps as RNTextProps,
} from "react-native";

import { useTheme } from "../theme/ThemeProvider";
import { textStyles, type ColorTokens, type TextStyleName } from "../tokens";

export type TextTone = keyof ColorTokens["text"];

export type TextProps = Omit<RNTextProps, "ref"> & {
  ref?: Ref<HostInstance>;
  /** Material 3 text style, by role. Defaults to `bodyMedium`. */
  variant?: TextStyleName;
  /** Semantic colour. Defaults to `primary`. */
  tone?: TextTone;
};

/**
 * All app text goes through this component, so size, weight and colour come
 * from tokens. Text scales with the system text size; give containers room to
 * grow instead of capping it.
 */
export function Text({
  variant = "bodyMedium",
  tone = "primary",
  style,
  ...props
}: TextProps) {
  const { colors, textStyles: scaled } = useTheme();
  // Text that keeps its size keeps its line height too.
  const styles = props.allowFontScaling === false ? textStyles : scaled;
  return (
    <RNText
      style={[styles[variant], { color: colors.text[tone] }, style]}
      {...props}
    />
  );
}
