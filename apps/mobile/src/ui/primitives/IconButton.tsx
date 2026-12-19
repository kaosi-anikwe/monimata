import {
  StyleSheet,
  type GestureResponderEvent,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { FeedbackPressable } from "../internal/FeedbackPressable";
import { hitSlopFor, impactFeedback } from "../internal/feedback";
import { useTheme } from "../theme/ThemeProvider";
import { radius, sizes } from "../tokens";
import { Icon, type UntitledIcon } from "./Icon";

export type IconButtonProps = {
  icon: UntitledIcon;
  /** Required: the button has no visible text. */
  accessibilityLabel: string;
  onPress?: (event: GestureResponderEvent) => void;
  disabled?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/** Round outlined icon button (bell, ⋯ in the Plan header). */
export function IconButton({
  icon,
  accessibilityLabel,
  onPress,
  disabled = false,
  testID,
  style,
}: IconButtonProps) {
  const { colors } = useTheme();
  return (
    <FeedbackPressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={hitSlopFor(sizes.iconButton)}
      onPress={(event) => {
        impactFeedback();
        onPress?.(event);
      }}
      testID={testID}
      style={[
        styles.base,
        {
          backgroundColor: colors.background.card,
          borderColor: colors.border.default,
        },
        style,
      ]}
    >
      <Icon icon={icon} size="md" />
    </FeedbackPressable>
  );
}

const styles = StyleSheet.create({
  base: {
    width: sizes.iconButton,
    height: sizes.iconButton,
    borderRadius: radius.full,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
