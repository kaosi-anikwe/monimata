import {
  ActivityIndicator,
  StyleSheet,
  type GestureResponderEvent,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  type CSSTransitionProperties,
} from "react-native-reanimated";

import { FeedbackPressable } from "../internal/FeedbackPressable";
import { hitSlopFor, impactFeedback } from "../internal/feedback";
import { cssEasing } from "../internal/motion";
import { useTheme } from "../theme/ThemeProvider";
import {
  motion,
  radius,
  shadows,
  sizes,
  space,
  type TextStyleName,
} from "../tokens";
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
 * smaller sizes hug their label. While loading, the label fades out under a
 * spinner but keeps its space, so the button doesn't change width.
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
    <FeedbackPressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      dimmed={disabled}
      hitSlop={hitSlopFor(height)}
      onPress={(event) => {
        impactFeedback();
        onPress?.(event);
      }}
      testID={testID}
      style={[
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
        style,
      ]}
    >
      <Animated.View
        style={[styles.content, { opacity: loading ? 0 : 1 }, fade]}
        accessibilityElementsHidden={loading}
        importantForAccessibility={loading ? "no-hide-descendants" : "auto"}
      >
        {icon && <Icon icon={icon} size={spec.icon} color={labelColor} />}
        <Text
          variant={spec.text}
          style={{ color: labelColor }}
          numberOfLines={1}
        >
          {label}
        </Text>
      </Animated.View>
      {/* Always mounted so the crossfade is a transition, which also means a
          button that is loading from its first render shows the spinner at once. */}
      <Animated.View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[
          StyleSheet.absoluteFill,
          styles.spinner,
          { opacity: loading ? 1 : 0 },
          fade,
        ]}
      >
        <ActivityIndicator color={labelColor} animating={loading} />
      </Animated.View>
    </FeedbackPressable>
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
  spinner: { alignItems: "center", justifyContent: "center" },
});

/** Label and spinner crossfade. */
const fade: CSSTransitionProperties<ViewStyle> = {
  transitionProperty: "opacity",
  transitionDuration: motion.duration.fast,
  transitionTimingFunction: cssEasing.out,
};
