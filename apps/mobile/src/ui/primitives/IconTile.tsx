// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { LEADING, useLeadingTile } from "../internal/ListContainer";
import { useTheme } from "../theme/ThemeProvider";
import { radius, sizes } from "../tokens";
import { Emoji } from "./Emoji";
import { Icon, type UntitledIcon } from "./Icon";
import { Text } from "./Text";

export type IconTileProps = {
  /** An Untitled UI icon, or a category emoji. */
  icon: UntitledIcon | string;
  style?: StyleProp<ViewStyle>;
};

/**
 * Holds a row's icon or emoji: a 36pt grey rounded square, or in a ListGroup's
 * row Material's round 40. Decorative.
 */
export function IconTile({ icon, style }: IconTileProps) {
  const { colors } = useTheme();
  const inRow = useLeadingTile();
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.base,
        { backgroundColor: colors.background.subtle },
        inRow,
        style,
      ]}
    >
      {typeof icon === "string" && inRow ? (
        <Emoji emoji={icon} box={LEADING} size={20} />
      ) : typeof icon === "string" ? (
        <Text variant="titleMedium" maxFontSizeMultiplier={1.2}>
          {icon}
        </Text>
      ) : (
        <Icon icon={icon} size="md" tone={inRow ? "secondary" : "primary"} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    width: sizes.iconTile,
    height: sizes.iconTile,
    borderRadius: radius.sm,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
});
