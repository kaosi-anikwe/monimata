// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { StyleSheet, View } from "react-native";

import { useTheme } from "../theme/ThemeProvider";
import { radius } from "../tokens";
import type { PillSurfaceProps } from "./PillSurface.types";

/** A segmented control's track or chosen segment in flat colour, filling its parent. */
export function FlatPill({ part }: PillSurfaceProps) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        styles.pill,
        part === "selected"
          ? { backgroundColor: colors.accent.lime }
          : {
              backgroundColor: colors.background.card,
              borderColor: colors.border.default,
              borderWidth: 1,
            },
      ]}
    />
  );
}

const styles = StyleSheet.create({ pill: { borderRadius: radius.full } });
