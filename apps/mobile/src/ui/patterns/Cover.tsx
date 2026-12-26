// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { StyleSheet, View } from "react-native";
import { FullWindowOverlay } from "react-native-screens";

import { useTheme } from "../theme/ThemeProvider";
import { layout } from "../tokens";
import type { CoverProps } from "./Cover.types";

/**
 * Hides the whole app, with any sheet, menu or alert that's open, and leaves
 * it as it was underneath. On iOS it's a window of its own, since a view would
 * lie under a native sheet, and a modal can't open over one.
 */
export function Cover({ visible, children, testID }: CoverProps) {
  const { colors } = useTheme();
  if (!visible) return null;
  return (
    <FullWindowOverlay>
      <View
        style={[styles.cover, { backgroundColor: colors.background.screen }]}
        testID={testID}
      >
        {children}
      </View>
    </FullWindowOverlay>
  );
}

const styles = StyleSheet.create({
  cover: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    padding: layout.screenPadding,
  },
});
