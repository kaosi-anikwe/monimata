// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Check } from "@untitledui/icons/Check";
import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, {
  useReducedMotion,
  type CSSTransitionProperties,
} from "react-native-reanimated";

import { FeedbackPressable } from "../internal/FeedbackPressable";
import { selectionFeedback } from "../internal/feedback";
import { cssEasing } from "../internal/motion";
import { useTheme } from "../theme/ThemeProvider";
import { motion, radius, sizes, space } from "../tokens";
import { Icon } from "./Icon";
import { Text } from "./Text";

export type OptionRowProps = {
  label: string;
  /** A second line under the label ("Top up only what you spent"). */
  description?: string;
  selected: boolean;
  onPress: () => void;
  emoji?: string;
  /** Drawn where the emoji goes, for an option with a mark (a brand logo). */
  leading?: ReactNode;
  /** `checkbox` for multi-select questions, `radio` for single-select. */
  role?: "radio" | "checkbox";
  disabled?: boolean;
  /** Defaults to the label and description. */
  accessibilityLabel?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * Full-width selectable option (onboarding questions). Selected rows get the
 * brand tint, a lime border and a check, so selection never relies on colour
 * alone. The tint and border ease in and the check grows into place.
 */
export function OptionRow({
  label,
  description,
  selected,
  onPress,
  emoji,
  leading,
  role = "checkbox",
  disabled = false,
  accessibilityLabel,
  testID,
  style,
}: OptionRowProps) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const checkScale = selected || reduceMotion ? 1 : CHECK_HIDDEN_SCALE;
  return (
    <FeedbackPressable
      accessibilityRole={role}
      accessibilityLabel={
        accessibilityLabel ?? (description ? `${label}, ${description}` : label)
      }
      accessibilityState={{ checked: selected, disabled }}
      disabled={disabled}
      pressedScale={0.98}
      transitionColors
      onPress={() => {
        selectionFeedback();
        onPress();
      }}
      testID={testID}
      style={[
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
        style,
      ]}
    >
      {leading ?? (emoji ? <Text variant="titleLarge">{emoji}</Text> : null)}
      {description ? (
        <View style={styles.label}>
          <Text variant="bodyLargeEmphasized">{label}</Text>
          <Text variant="bodyMedium" tone="secondary">
            {description}
          </Text>
        </View>
      ) : (
        <Text variant="bodyLargeEmphasized" style={styles.label}>
          {label}
        </Text>
      )}
      <Animated.View
        style={[
          styles.check,
          { opacity: selected ? 1 : 0, transform: [{ scale: checkScale }] },
          checkTransition,
        ]}
      >
        <Icon icon={Check} size="md" tone="brand" />
      </Animated.View>
    </FeedbackPressable>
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
});

const checkTransition: CSSTransitionProperties<ViewStyle> = {
  transitionProperty: ["opacity", "transform"],
  transitionDuration: motion.duration.fast,
  transitionTimingFunction: cssEasing.out,
};

/** A small glyph needs a bigger start than 0.9 for the growth to show. */
const CHECK_HIDDEN_SCALE = 0.6;
