// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { StyleSheet, View } from "react-native";

import { Text, radius, space, useTheme } from "@/ui";

import { Flame } from "./Flame";

/**
 * The Streak on the edge of the user's picture: its days, and a flame that's
 * grey until today counts. It says nothing more: what to do about it is
 * the user's to decide. What it sits on speaks for it (`inShort`).
 */
export function StreakBadge({ days, lit }: { days: number; lit: boolean }) {
  const { colors } = useTheme();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={styles.place}
    >
      <View
        style={[
          styles.badge,
          {
            backgroundColor: colors.background.screen,
            borderColor: colors.border.default,
          },
        ]}
        testID={lit ? "streak-badge-lit" : "streak-badge-unlit"}
      >
        <Flame size={12} lit={lit} />
        <Text
          variant="labelSmall"
          tone={lit ? "primary" : "secondary"}
          // The picture doesn't grow with the text, and a bigger badge would
          // cover it. Profile has the number at full size.
          allowFontScaling={false}
        >
          {days}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Centred on the picture's lower edge, however wide the number is.
  place: {
    position: "absolute",
    left: -space[3],
    right: -space[3],
    bottom: -space[2],
    alignItems: "center",
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingLeft: space[1],
    paddingRight: space[1.5],
    borderRadius: radius.full,
    borderWidth: 1,
  },
});
