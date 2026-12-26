// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { ChevronDown } from "@untitledui/icons/ChevronDown";
import { useContext, useState, type ReactNode } from "react";
import { Pressable, StyleSheet } from "react-native";
import Animated, {
  FadeIn,
  LinearTransition,
  type CSSTransitionProperties,
} from "react-native-reanimated";

import { PRESS_DELAY, pressedColor } from "../internal/feedback";
import {
  ListPositionContext,
  listItemShape,
  ONE_LINE,
} from "../internal/ListContainer";
import { cssEasing } from "../internal/motion";
import { Icon } from "../primitives/Icon";
import { Text } from "../primitives/Text";
import { useTheme } from "../theme/ThemeProvider";
import { motion, space } from "../tokens";

export type DisclosureRowProps = {
  title: string;
  /** What opens under the title. */
  children: ReactNode;
  testID?: string;
};

/**
 * A row of a ListGroup that opens to show more under it, such as a question
 * and its answer. For what a reader picks from many: an explanation everyone
 * needs stays open instead.
 */
export function DisclosureRow({ title, children, testID }: DisclosureRowProps) {
  const { colors } = useTheme();
  const position = useContext(ListPositionContext) ?? "only";
  const [open, setOpen] = useState(false);
  return (
    <Animated.View
      layout={LinearTransition.duration(motion.duration.base)}
      style={[
        styles.surface,
        { backgroundColor: colors.background.container },
        listItemShape(position),
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        unstable_pressDelay={PRESS_DELAY}
        android_ripple={{ color: pressedColor(colors.text.primary) }}
        style={styles.row}
        testID={testID}
      >
        <Text variant="bodyLarge" style={styles.title}>
          {title}
        </Text>
        <Animated.View
          style={[turn, { transform: [{ rotate: open ? "180deg" : "0deg" }] }]}
        >
          <Icon icon={ChevronDown} size="sm" tone="secondary" />
        </Animated.View>
      </Pressable>
      {open ? (
        <Animated.View
          entering={FadeIn.duration(motion.duration.base)}
          style={styles.content}
        >
          {children}
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

const turn: CSSTransitionProperties = {
  transitionProperty: "transform",
  transitionDuration: motion.duration.base,
  transitionTimingFunction: cssEasing.out,
};

const styles = StyleSheet.create({
  surface: { borderCurve: "continuous", overflow: "hidden" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    minHeight: ONE_LINE,
    paddingHorizontal: space[4],
    paddingVertical: space[2.5],
  },
  title: { flex: 1 },
  content: { paddingHorizontal: space[4], paddingBottom: space[4] },
});
