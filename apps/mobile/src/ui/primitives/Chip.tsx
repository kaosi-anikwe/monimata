import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { FeedbackPressable } from "../internal/FeedbackPressable";
import { hitSlopFor, selectionFeedback } from "../internal/feedback";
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
  /**
   * `fill`: lime when selected (filters, pickers). `tint`: the onboarding's
   * larger choice chip, brand tint and a lime border when selected, like
   * `OptionRow`.
   */
  appearance?: "fill" | "tint";
  disabled?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/** Selectable pill: lime fill (or brand tint) when selected, outlined otherwise. */
export function Chip({
  label,
  selected,
  onPress,
  emoji,
  count,
  role = "button",
  appearance = "fill",
  disabled = false,
  testID,
  style,
}: ChipProps) {
  const { colors } = useTheme();
  const tint = appearance === "tint";
  const tone = selected ? (tint ? "primary" : "onAccent") : "secondary";
  return (
    <FeedbackPressable
      accessibilityRole={role}
      accessibilityLabel={count === undefined ? label : `${label}, ${count}`}
      accessibilityState={
        role === "button"
          ? { selected, disabled }
          : { checked: selected, disabled }
      }
      disabled={disabled}
      hitSlop={hitSlopFor(tint ? sizes.chipLarge : sizes.chip)}
      onPress={() => {
        selectionFeedback();
        onPress();
      }}
      testID={testID}
      style={[
        styles.base,
        tint && styles.tint,
        selected
          ? tint
            ? {
                backgroundColor: colors.background.brandTint,
                borderColor: colors.border.selected,
              }
            : {
                backgroundColor: colors.accent.lime,
                borderColor: colors.accent.lime,
              }
          : {
              backgroundColor: colors.background.card,
              borderColor: colors.border.default,
            },
        style,
      ]}
    >
      <View style={[styles.content, tint && styles.tintContent]}>
        {emoji ? <Text variant="body">{emoji}</Text> : null}
        <Text
          variant={tint ? "bodyStrong" : selected ? "captionStrong" : "caption"}
          tone={tone}
        >
          {label}
        </Text>
        {count !== undefined ? (
          <Text variant="captionStrong" tone={tone}>
            {count}
          </Text>
        ) : null}
      </View>
    </FeedbackPressable>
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
  tint: { minHeight: sizes.chipLarge, paddingHorizontal: space[3] },
  content: { flexDirection: "row", alignItems: "center", gap: space[1] },
  tintContent: { gap: space[1.5] },
});
