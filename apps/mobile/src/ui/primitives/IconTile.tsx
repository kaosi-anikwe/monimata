import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { useTheme } from "../theme/ThemeProvider";
import { radius, sizes } from "../tokens";
import { Icon, type UntitledIcon } from "./Icon";
import { Text } from "./Text";

export type IconTileProps = {
  /** An Untitled UI icon, or a category emoji. */
  icon: UntitledIcon | string;
  style?: StyleProp<ViewStyle>;
};

/** 36pt grey rounded square holding a row's icon or emoji. Decorative. */
export function IconTile({ icon, style }: IconTileProps) {
  const { colors } = useTheme();
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.base,
        { backgroundColor: colors.background.subtle },
        style,
      ]}
    >
      {typeof icon === "string" ? (
        <Text variant="titleMedium" maxFontSizeMultiplier={1.2}>
          {icon}
        </Text>
      ) : (
        <Icon icon={icon} size="md" />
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
