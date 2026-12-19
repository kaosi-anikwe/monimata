import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { hitSlopFor, impactFeedback, pressedStyle } from "../internal/feedback";
import { useTheme } from "../theme/ThemeProvider";
import { radius, shadows, sizes, space, type TextStyleName } from "../tokens";
import { Icon, type UntitledIcon } from "./Icon";
import { Text } from "./Text";

export type ButtonVariant = "primary" | "secondary";
export type ButtonSize = keyof typeof sizes.button;

export type ButtonProps = {
  label: string;
  onPress?: (event: GestureResponderEvent) => void;
  /** `primary`: dark pill. `secondary`: outlined pill. */
  variant?: ButtonVariant;
  /** `lg` 48 (screen actions), `md` 40, `sm` 36 (card actions), `xs` 32 (header actions). */
  size?: ButtonSize;
  /** Leading icon, e.g. Plus for "+ Add account". */
  icon?: UntitledIcon;
  loading?: boolean;
  disabled?: boolean;
  /** Defaults to `label`. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
  /** Layout only (margins, alignSelf, flex). */
  style?: StyleProp<ViewStyle>;
};

const sizeSpec: Record<
  ButtonSize,
  { text: TextStyleName; paddingHorizontal: number; icon: "xs" | "sm" | "md" }
> = {
  lg: { text: "headline", paddingHorizontal: space[6], icon: "md" },
  md: { text: "bodyStrong", paddingHorizontal: space[5], icon: "sm" },
  sm: { text: "bodyStrong", paddingHorizontal: space[4], icon: "sm" },
  xs: { text: "captionStrong", paddingHorizontal: space[3], icon: "xs" },
};

/**
 * Pill button. `lg` stretches to its container (full-width screen actions);
 * smaller sizes hug their label.
 */
export function Button({
  label,
  onPress,
  variant = "primary",
  size = "lg",
  icon,
  loading = false,
  disabled = false,
  accessibilityLabel,
  accessibilityHint,
  testID,
  style,
}: ButtonProps) {
  const { colors } = useTheme();
  const spec = sizeSpec[size];
  const height = sizes.button[size];
  const inactive = disabled || loading;
  const primary = variant === "primary";
  const labelColor = primary ? colors.action.onPrimary : colors.text.primary;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      hitSlop={hitSlopFor(height)}
      onPress={(event) => {
        impactFeedback();
        onPress?.(event);
      }}
      testID={testID}
      style={({ pressed }) => [
        styles.base,
        { height, paddingHorizontal: spec.paddingHorizontal },
        size === "lg" ? styles.stretch : styles.hug,
        primary
          ? {
              backgroundColor: colors.action.primaryBottom,
              experimental_backgroundImage: `linear-gradient(180deg, ${colors.action.primaryTop}, ${colors.action.primaryBottom})`,
              borderColor: colors.action.primaryBorder,
              boxShadow: size === "lg" ? shadows.button : undefined,
            }
          : {
              backgroundColor: colors.background.card,
              borderColor: colors.action.secondaryBorder,
            },
        disabled && styles.disabled,
        !inactive && pressedStyle(pressed),
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={labelColor} />
      ) : (
        <View style={styles.content}>
          {icon && <Icon icon={icon} size={spec.icon} color={labelColor} />}
          <Text
            variant={spec.text}
            style={{ color: labelColor }}
            numberOfLines={1}
          >
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.full,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  stretch: { alignSelf: "stretch" },
  hug: { alignSelf: "flex-start" },
  content: { flexDirection: "row", alignItems: "center", gap: space[1] },
  disabled: { opacity: 0.4 },
});
