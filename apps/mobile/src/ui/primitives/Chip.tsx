import {
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import {
  hitSlopFor,
  pressedStyle,
  selectionFeedback,
} from "../internal/feedback";
import { useTheme } from "../theme/ThemeProvider";
import { radius, sizes, space } from "../tokens";
import { Text } from "./Text";

export type ChipProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
  /** Category or option emoji, shown before the label. */
  emoji?: string;
  /** Count shown after the label (filter views). */
  count?: number;
  /** `radio` inside single-select groups, `checkbox` inside multi-select groups. */
  role?: "radio" | "checkbox" | "button";
  disabled?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/** Selectable pill: lime fill when selected, outlined otherwise. */
export function Chip({
  label,
  selected,
  onPress,
  emoji,
  count,
  role = "button",
  disabled = false,
  testID,
  style,
}: ChipProps) {
  const { colors } = useTheme();
  const tone = selected ? "onAccent" : "secondary";
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityLabel={count === undefined ? label : `${label}, ${count}`}
      accessibilityState={
        role === "button"
          ? { selected, disabled }
          : { checked: selected, disabled }
      }
      disabled={disabled}
      hitSlop={hitSlopFor(sizes.chip)}
      onPress={() => {
        selectionFeedback();
        onPress();
      }}
      testID={testID}
      style={({ pressed }) => [
        styles.base,
        selected
          ? {
              backgroundColor: colors.accent.lime,
              borderColor: colors.accent.lime,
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
      <View style={styles.content}>
        {emoji ? <Text variant="body">{emoji}</Text> : null}
        <Text variant={selected ? "captionStrong" : "caption"} tone={tone}>
          {label}
        </Text>
        {count !== undefined ? (
          <Text variant="captionStrong" tone={tone}>
            {count}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: sizes.chip,
    borderRadius: radius.full,
    borderWidth: 1,
    paddingHorizontal: space[3],
    alignSelf: "flex-start",
    justifyContent: "center",
  },
  content: { flexDirection: "row", alignItems: "center", gap: space[1] },
  disabled: { opacity: 0.4 },
});
