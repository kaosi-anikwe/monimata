// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTheme } from "../theme/ThemeProvider";

/** How far past the status bar it reaches, as in Android's own sample. */
const REACH = 1.2;

/**
 * Keeps the clock and battery readable over a screen without a header bar:
 * what scrolls under them fades into the screen's colour. Android has a view
 * for this but no React Native package offers it, and iOS only draws its own
 * under a bar, so it's drawn here for both, as Android's guide does for
 * Compose. Render it after the screen's scroll view.
 */
export function StatusBarFade({
  color,
}: {
  /** "#RRGGBB", where the screen's top isn't its background colour. */
  color?: string;
}) {
  const { colors } = useTheme();
  const { top } = useSafeAreaInsets();
  const from = color ?? colors.background.screen;
  return (
    <View
      pointerEvents="none"
      style={[
        styles.fade,
        {
          height: top * REACH,
          experimental_backgroundImage: `linear-gradient(180deg, ${from}, ${from}CC, ${from}00)`,
        },
      ]}
      testID="status-bar-fade"
    />
  );
}

const styles = StyleSheet.create({
  fade: { position: "absolute", top: 0, left: 0, right: 0 },
});
