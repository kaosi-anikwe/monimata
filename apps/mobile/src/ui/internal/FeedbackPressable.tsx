// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useState } from "react";
import {
  Pressable,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  useReducedMotion,
  type CSSTransitionProperties,
} from "react-native-reanimated";

import { useSaysChecked } from "@/lib/a11y/useSaysChecked";

import { motion } from "../tokens";
import { cssEasing } from "./motion";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

const DISABLED_OPACITY = 0.4;
/** Reduce Motion swaps the shrink for a dim that still shows the press. */
const REDUCED_MOTION_OPACITY = 0.7;

export type FeedbackPressableProps = Omit<PressableProps, "style"> & {
  style?: StyleProp<ViewStyle>;
  /** Scale while pressed: 0.97 for buttons and chips, 0.98 for wide rows, 1 for none. */
  pressedScale?: number;
  /** Opacity while pressed, for list rows and fields that dim rather than shrink. */
  pressedOpacity?: number;
  /** Draw at the disabled opacity. Defaults to `disabled`; a loading button is disabled but not dimmed. */
  dimmed?: boolean;
  /** Also ease background and border colour changes (selection), 150ms. */
  transitionColors?: boolean;
};

/**
 * Pressable that eases into its pressed state on touch-down and back on
 * release (120ms, strong ease-out), so a press reads as physical rather than
 * a state flip. Feedback starts on press-in; the action still fires on
 * release. The disabled dim fades the same way when a form becomes valid.
 */
export function FeedbackPressable({
  style,
  pressedScale = 0.97,
  pressedOpacity = 1,
  disabled,
  dimmed = !!disabled,
  transitionColors = false,
  onPressIn,
  onPressOut,
  onPress,
  ...props
}: FeedbackPressableProps) {
  const [pressed, setPressed] = useState(false);
  const reduceMotion = useReducedMotion();
  const active = pressed && !disabled;

  const saysChecked = useSaysChecked(props.accessibilityState?.checked);

  const scale = active && !reduceMotion ? pressedScale : 1;
  const pressOpacity =
    reduceMotion && pressedScale < 1
      ? Math.min(pressedOpacity, REDUCED_MOTION_OPACITY)
      : pressedOpacity;
  const opacity = dimmed ? DISABLED_OPACITY : active ? pressOpacity : 1;

  return (
    <AnimatedPressable
      disabled={disabled}
      onPress={(event) => {
        saysChecked();
        onPress?.(event);
      }}
      onPressIn={(event) => {
        setPressed(true);
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        setPressed(false);
        onPressOut?.(event);
      }}
      style={[
        style,
        { opacity, transform: [{ scale }] },
        transitionColors ? colorTransition : pressTransition,
      ]}
      {...props}
    />
  );
}

const pressTransition: CSSTransitionProperties<ViewStyle> = {
  transitionProperty: ["transform", "opacity"],
  transitionDuration: motion.duration.press,
  transitionTimingFunction: cssEasing.out,
};

const colorTransition: CSSTransitionProperties<ViewStyle> = {
  transitionProperty: [
    "transform",
    "opacity",
    "backgroundColor",
    "borderColor",
  ],
  transitionDuration: [
    motion.duration.press,
    motion.duration.press,
    motion.duration.fast,
    motion.duration.fast,
  ],
  transitionTimingFunction: [cssEasing.out, cssEasing.out, "ease", "ease"],
};
