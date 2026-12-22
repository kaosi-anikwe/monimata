import { AlertCircle } from "@untitledui/icons/AlertCircle";
import { ChevronRight } from "@untitledui/icons/ChevronRight";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";

import { Icon, Text, motion, radius, sizes, space, useTheme } from "@/ui";

/**
 * "Cover 2 overspent categories" on the Plan (Figma 109:24545), while the
 * month on show has any. Opens Overspent categories.
 */
export function OverspentBanner({
  count,
  onPress,
}: {
  count: number;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const label = `Cover ${count} overspent ${count === 1 ? "category" : "categories"}`;
  return (
    <Animated.View
      entering={FadeIn.duration(motion.duration.base)}
      exiting={FadeOut.duration(motion.duration.fast)}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        style={({ pressed }) => [
          styles.banner,
          {
            backgroundColor: colors.status.dangerTint,
            borderColor: colors.border.default,
          },
          pressed && styles.pressed,
        ]}
        testID="overspent-banner"
      >
        <View
          style={[styles.badge, { backgroundColor: colors.background.card }]}
        >
          <Icon icon={AlertCircle} size="sm" tone="danger" />
        </View>
        <Text variant="bodyLarge" style={styles.text}>
          {label}
        </Text>
        <Icon icon={ChevronRight} size="sm" tone="secondary" />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    padding: space[3],
    borderRadius: radius.lg,
    borderCurve: "continuous",
    borderWidth: StyleSheet.hairlineWidth,
  },
  badge: {
    width: sizes.iconTile,
    height: sizes.iconTile,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  text: { flex: 1 },
  pressed: { opacity: 0.6 },
});
