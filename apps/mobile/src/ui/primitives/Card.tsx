// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { ReactNode } from "react";
import {
  StyleSheet,
  View,
  type StyleProp,
  type ViewProps,
  type ViewStyle,
} from "react-native";

import { useTheme } from "../theme/ThemeProvider";
import { layout, radius } from "../tokens";

export type CardProps = Omit<ViewProps, "style"> & {
  /** `outlined`: white card with a border (lists, summaries). `filled`: grey tile without one (stat tiles). */
  variant?: "outlined" | "filled";
  /** Inner padding; on by default. */
  padded?: boolean;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
};

export function Card({
  variant = "outlined",
  padded = true,
  children,
  style,
  ...props
}: CardProps) {
  const { colors } = useTheme();
  const outlined = variant === "outlined";
  return (
    <View
      style={[
        styles.base,
        outlined
          ? {
              backgroundColor: colors.background.card,
              borderColor: colors.border.default,
              borderWidth: 1,
              borderRadius: radius.lg,
            }
          : {
              backgroundColor: colors.background.subtle,
              borderRadius: radius.md,
            },
        padded && styles.padded,
        style,
      ]}
      {...props}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: { borderCurve: "continuous", overflow: "hidden" },
  padded: { padding: layout.cardPadding },
});
