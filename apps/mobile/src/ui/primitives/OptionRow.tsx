import { Check } from "@untitledui/icons/Check";
import {
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { pressedStyle, selectionFeedback } from "../internal/feedback";
import { useTheme } from "../theme/ThemeProvider";
import { radius, sizes, space } from "../tokens";
import { Icon } from "./Icon";
import { Text } from "./Text";

export type OptionRowProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
  emoji?: string;
  /** `checkbox` for multi-select questions, `radio` for single-select. */
  role?: "radio" | "checkbox";
  disabled?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * Full-width selectable option (onboarding questions). Selected rows get the
 * brand tint, a lime border and a check, so selection never relies on colour
 * alone.
 */
export function OptionRow({
  label,
  selected,
  onPress,
  emoji,
  role = "checkbox",
  disabled = false,
  testID,
  style,
}: OptionRowProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityState={{ checked: selected, disabled }}
      disabled={disabled}
      onPress={() => {
        selectionFeedback();
        onPress();
      }}
      testID={testID}
      style={({ pressed }) => [
        styles.base,
        selected
          ? {
              backgroundColor: colors.background.brandTint,
              borderColor: colors.border.selected,
            }
          : {
              backgroundColor: colors.background.card,
              borderColor: colors.border.default,
            },
        disabled && styles.disabled,
        !disabled && pressedStyle(pressed),
        style,
      ]}
    >
      {emoji ? <Text variant="title4">{emoji}</Text> : null}
      <Text variant="bodyLarge" style={styles.label}>
        {label}
      </Text>
      <View style={styles.check}>
        {selected ? <Icon icon={Check} size="md" tone="brand" /> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: sizes.optionRow,
    borderRadius: radius.lg,
    borderCurve: "continuous",
    borderWidth: 1,
    paddingHorizontal: space[4],
    paddingVertical: space[2],
    flexDirection: "row",
    alignItems: "center",
    gap: space[2.5],
  },
  label: { flex: 1 },
  check: { width: sizes.icon.md },
  disabled: { opacity: 0.4 },
});
