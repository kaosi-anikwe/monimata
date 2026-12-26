// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { StyleSheet, View } from "react-native";

import { Icon, type UntitledIcon } from "../primitives/Icon";
import { useTheme } from "../theme/ThemeProvider";
import { radius, sizes } from "../tokens";

/**
 * The round button a Menu opens from, drawn like IconButton. It's a plain
 * view: the menu wraps it in the press handler.
 */
export function MenuTrigger({
  icon,
  accessibilityLabel,
  plain = false,
}: {
  icon: UntitledIcon;
  accessibilityLabel: string;
  /** No circle around it, as in IconButton. */
  plain?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View
      accessible
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={[
        plain ? styles.plain : styles.trigger,
        plain
          ? undefined
          : {
              backgroundColor: colors.background.card,
              borderColor: colors.border.default,
            },
      ]}
    >
      <Icon icon={icon} size={plain ? "lg" : "md"} />
    </View>
  );
}

const styles = StyleSheet.create({
  plain: {
    width: sizes.barButton,
    height: sizes.barButton,
    alignItems: "center",
    justifyContent: "center",
  },
  trigger: {
    width: sizes.iconButton,
    height: sizes.iconButton,
    borderRadius: radius.full,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
