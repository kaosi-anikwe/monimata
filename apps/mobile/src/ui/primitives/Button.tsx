// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { ReactNode } from "react";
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

import { Check } from "@untitledui/icons/Check";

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

/** `danger` is secondary with red text, for deleting. */
export type ButtonVariant = "primary" | "secondary" | "danger";
export type ButtonSize = keyof typeof sizes.button;

export type ButtonProps = {
  label: string;
  onPress?: (event: GestureResponderEvent) => void;
  /** `primary`: dark pill. `secondary`: outlined pill. */
  variant?: ButtonVariant;
  /** `lg` 48 (screen actions), `provider` 44 (sign in with Google / Apple), `md` 40, `sm` 36 (card actions), `xs` 32 (header actions). */
  size?: ButtonSize;
  /** Leading icon, e.g. Plus for "+ Add account". */
  icon?: UntitledIcon;
  /** A leading mark that isn't an icon (the Google and Apple logos); replaces `icon`. */
  leading?: ReactNode;
  loading?: boolean;
  /**
   * The action went through: a tick replaces the label (and the spinner)
   * until the screen moves on. The button stops taking presses.
   */
  done?: boolean;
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
  lg: { text: "titleMedium", paddingHorizontal: space[6], icon: "md" },
  provider: { text: "titleMedium", paddingHorizontal: space[6], icon: "md" },
  md: { text: "labelLarge", paddingHorizontal: space[5], icon: "sm" },
  sm: { text: "labelLarge", paddingHorizontal: space[4], icon: "sm" },
  xs: { text: "labelLarge", paddingHorizontal: space[3], icon: "xs" },
};

/**
 * Pill button. `lg` and `provider` stretch to their container (full-width actions);
 * smaller sizes hug their label. While loading, the label fades out under a
 * spinner but keeps its space, so the button doesn't change width.
 */
export function Button({
  label,
  onPress,
  variant = "primary",
  size = "lg",
  icon,
  leading,
  loading = false,
  done = false,
  disabled = false,
  accessibilityLabel,
  accessibilityHint,
  testID,
  style,
}: ButtonProps) {
  const { colors } = useTheme();
  const spec = sizeSpec[size];
  const height = sizes.button[size];
  const inactive = disabled || loading || done;
  const busy = loading && !done;
  const primary = variant === "primary";
  const labelColor = primary
    ? colors.action.onPrimary
    : variant === "danger"
      ? colors.text.danger
      : colors.text.primary;

  return (
    <FeedbackPressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy }}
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
        // A minimum, not a height: at large text sizes the label wraps to a
        // second line and the button grows to hold it, never truncating.
        {
          minHeight: height,
          paddingHorizontal: spec.paddingHorizontal,
          paddingVertical: space[1.5],
        },
        size === "lg" || size === "provider" ? styles.stretch : styles.hug,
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
        style={[
          styles.content,
          leading ? styles.markGap : null,
          { opacity: busy || done ? 0 : 1 },
          fade,
        ]}
        accessibilityElementsHidden={busy || done}
        importantForAccessibility={
          busy || done ? "no-hide-descendants" : "auto"
        }
      >
        {leading ??
          (icon && <Icon icon={icon} size={spec.icon} color={labelColor} />)}
        <Text
          variant={spec.text}
          style={[styles.label, { color: labelColor }]}
          numberOfLines={2}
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
          { opacity: busy ? 1 : 0 },
          fade,
        ]}
      >
        <ActivityIndicator color={labelColor} animating={busy} />
      </Animated.View>
      <Animated.View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[
          StyleSheet.absoluteFill,
          styles.spinner,
          {
            opacity: done ? 1 : 0,
            transform: [{ scale: done ? 1 : 0.6 }],
          },
          pop,
        ]}
      >
        <Icon icon={Check} size={spec.icon} color={labelColor} />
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
  markGap: { gap: space[2.5] },
  label: { flexShrink: 1, textAlign: "center" },
  spinner: { alignItems: "center", justifyContent: "center" },
});

/** The tick pops in a little past full size, then settles. */
const pop: CSSTransitionProperties<ViewStyle> = {
  transitionProperty: ["opacity", "transform"],
  transitionDuration: motion.duration.base,
  transitionTimingFunction: cssEasing.overshoot,
};

/** Label and spinner crossfade. */
const fade: CSSTransitionProperties<ViewStyle> = {
  transitionProperty: "opacity",
  transitionDuration: motion.duration.fast,
  transitionTimingFunction: cssEasing.out,
};
