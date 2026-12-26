// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cubicBezier, Easing } from "react-native-reanimated";

import { motion } from "../tokens";

/** Motion-token curves for `withTiming` and layout animations. */
export const easing = {
  out: Easing.bezier(...motion.easing.out),
  inOut: Easing.bezier(...motion.easing.inOut),
  overshoot: Easing.bezier(...motion.easing.overshoot),
};

/** The same curves for CSS transitions (`transitionTimingFunction`). */
export const cssEasing = {
  out: cubicBezier(...motion.easing.out),
  inOut: cubicBezier(...motion.easing.inOut),
  overshoot: cubicBezier(...motion.easing.overshoot),
};
