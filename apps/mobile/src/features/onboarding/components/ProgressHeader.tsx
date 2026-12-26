// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The questionnaire's header (Figma 55:9792): a back chevron and a thin
 * progress bar. It stays mounted over the pages, so moving to the next
 * question grows the same bar instead of drawing a new one. It fades away on
 * steps without progress (Welcome, Building, Create account).
 */
import { ChevronLeft } from "@untitledui/icons/ChevronLeft";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, {
  useReducedMotion,
  type CSSTransitionProperties,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Icon, motion, ProgressBar, space, useTheme } from "@/ui";

/**
 * Figma: the bar starts 73 pt in from each edge; it and the chevron centre
 * 12 pt under the status bar.
 */
const BAR_INSET = 73;
const CENTRE = 12;
const HEIGHT = 44;
/** Where the header ends, under the status bar: pages start below it. */
export const PROGRESS_HEADER_BOTTOM = CENTRE + HEIGHT / 2;

export function ProgressHeader({
  progress,
  onBack,
}: {
  /** 0 to 1, or undefined to hide the header. */
  progress: number | undefined;
  onBack: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const shown = progress !== undefined;

  return (
    <Animated.View
      pointerEvents={shown ? "box-none" : "none"}
      accessibilityElementsHidden={!shown}
      importantForAccessibility={shown ? "auto" : "no-hide-descendants"}
      style={[
        styles.header,
        { top: insets.top + CENTRE - HEIGHT / 2, opacity: shown ? 1 : 0 },
        !reduced && fade,
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back"
        onPress={onBack}
        hitSlop={space[2]}
        style={styles.back}
      >
        <Icon icon={ChevronLeft} size="lg" color={colors.text.primary} />
      </Pressable>
      <View style={styles.bar}>
        <ProgressBar
          value={progress ?? 0}
          size="thin"
          accessibilityLabel="Questions answered"
        />
      </View>
    </Animated.View>
  );
}

const fade: CSSTransitionProperties = {
  transitionProperty: "opacity",
  transitionDuration: motion.duration.base,
  transitionTimingFunction: "ease-out",
};

const styles = StyleSheet.create({
  header: {
    position: "absolute",
    left: 0,
    right: 0,
    height: HEIGHT,
    justifyContent: "center",
  },
  back: {
    position: "absolute",
    left: space[1.5],
    top: 0,
    width: HEIGHT,
    height: HEIGHT,
    alignItems: "center",
    justifyContent: "center",
  },
  bar: { marginHorizontal: BAR_INSET },
});
