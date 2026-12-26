// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * How page content arrives and leaves. Items rise in one after another with
 * a spring (`Rise`), from the side the user is moving towards; a page leaves
 * as one quick fade (`pageExit`).
 */
import { createContext, use, useMemo, type ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import Animated, {
  ReduceMotion,
  withDelay,
  withSpring,
  withTiming,
} from "react-native-reanimated";

import { EXIT_MS, MAX_STAGGERED, springs, STAGGER_MS } from "./poses";

export type PageMotion = {
  /** Delay before the first item. */
  baseDelay: number;
  /** 1: content enters from the right; -1: from the left; 0: from below. */
  direction: 1 | -1 | 0;
  reduced: boolean;
};

const PageMotionContext = createContext<PageMotion>({
  baseDelay: 0,
  direction: 0,
  reduced: false,
});

export const PageMotionProvider = PageMotionContext;

export function usePageMotion(): PageMotion {
  return use(PageMotionContext);
}

/** Delay of the item at `index` in the page's stagger. */
export function itemDelay(motion: PageMotion, index: number): number {
  return motion.reduced
    ? motion.baseDelay
    : motion.baseDelay + Math.min(index, MAX_STAGGERED) * STAGGER_MS;
}

function riseIn(dx: number, dy: number, delay: number, reduced: boolean) {
  const { duration, dampingRatio } = springs.pop;
  return () => {
    "worklet";
    if (reduced) {
      // This is already the reduced version, so Reanimated must run it as
      // written: left to the system setting, it applies the initial values
      // and skips the animation, and the content never appears.
      return {
        initialValues: { opacity: 0 },
        animations: {
          opacity: withDelay(
            delay,
            withTiming(1, { duration: 200, reduceMotion: ReduceMotion.Never }),
            ReduceMotion.Never,
          ),
        },
      };
    }
    return {
      initialValues: {
        opacity: 0,
        transform: [{ translateX: dx }, { translateY: dy }],
      },
      animations: {
        opacity: withDelay(delay, withTiming(1, { duration: 220 })),
        transform: [
          {
            translateX: withDelay(
              delay,
              withSpring(0, { duration, dampingRatio }),
            ),
          },
          {
            translateY: withDelay(
              delay,
              withSpring(0, { duration, dampingRatio }),
            ),
          },
        ],
      },
    };
  };
}

/** A piece of page content that rises in at its place in the stagger. */
export function Rise({
  index = 0,
  children,
  style,
}: {
  index?: number;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const motion = usePageMotion();
  const delay = itemDelay(motion, index);
  const dx = motion.direction * 24;
  const dy = motion.direction === 0 ? 16 : 0;
  const entering = useMemo(
    () => riseIn(dx, dy, delay, motion.reduced),
    [dx, dy, delay, motion.reduced],
  );
  return (
    <Animated.View entering={entering} style={style}>
      {children}
    </Animated.View>
  );
}

/** The whole page leaving: a quick fade, drifting away from where we're going. */
export function pageExit(direction: 1 | -1, reduced: boolean) {
  const dx = reduced ? 0 : direction * -8;
  return () => {
    "worklet";
    return {
      initialValues: { opacity: 1, transform: [{ translateX: 0 }] },
      animations: {
        opacity: withTiming(0, { duration: EXIT_MS }),
        transform: [{ translateX: withTiming(dx, { duration: EXIT_MS }) }],
      },
    };
  };
}
