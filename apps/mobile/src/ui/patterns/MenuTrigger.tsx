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
}: {
  icon: UntitledIcon;
  accessibilityLabel: string;
}) {
  const { colors } = useTheme();
  return (
    <View
      accessible
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.trigger,
        {
          backgroundColor: colors.background.card,
          borderColor: colors.border.default,
        },
      ]}
    >
      <Icon icon={icon} size="md" />
    </View>
  );
}

const styles = StyleSheet.create({
  trigger: {
    width: sizes.iconButton,
    height: sizes.iconButton,
    borderRadius: radius.full,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
