// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { createContext, useContext, useState, type ReactNode } from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  type CSSTransitionProperties,
} from "react-native-reanimated";

import { useTheme } from "../theme/ThemeProvider";
import { layout, motion, radius, space } from "../tokens";
import { PRESS_DELAY, PRESSED, pressedColor } from "./feedback";
import { cssEasing } from "./motion";

/** Where a row is in its group, which its corners follow. */
export type ListPosition = "only" | "first" | "middle" | "last";

export function positionOf(index: number, count: number): ListPosition {
  if (count === 1) return "only";
  if (index === 0) return "first";
  return index === count - 1 ? "last" : "middle";
}

/** The space between a group's rows: the `gap` of whatever lays them out. */
export const LIST_GAP = 2;

/** Material's sizes: the leading container, and the least height per kind. */
export const LEADING = 40;
export const ONE_LINE = 56;
export const TWO_LINE = 72;

/** A row's place in the ListGroup around it; null outside one. */
export const ListPositionContext = createContext<ListPosition | null>(null);

/**
 * Whether rows sit straight on what's behind them, with a hairline between
 * them in place of containers. Always so on a sheet, itself a container.
 */
export const PlainListContext = createContext(false);

/** What the leading icon, emoji or logo of a group's row sits on. */
export function useLeadingTile(): ViewStyle | null {
  const { colors } = useTheme();
  const plain = useContext(PlainListContext);
  const position = useContext(ListPositionContext);
  if (position === null) return null;
  return {
    width: LEADING,
    height: LEADING,
    borderRadius: radius.full,
    backgroundColor: plain ? colors.background.tile : colors.background.screen,
  };
}

/** A row's corners: wide at its group's ends, tight between rows. */
export function listItemShape(position: ListPosition) {
  const top =
    position === "first" || position === "only" ? radius.lg : radius.xs;
  const bottom =
    position === "last" || position === "only" ? radius.lg : radius.xs;
  return {
    borderTopLeftRadius: top,
    borderTopRightRadius: top,
    borderBottomLeftRadius: bottom,
    borderBottomRightRadius: bottom,
  };
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type Props = {
  position: ListPosition;
  /**
   * The chosen one: tinted, with all its corners wide. In a plain list only
   * its check says so.
   */
  selected?: boolean;
  /** Before the rest of the row, whose hairline starts after it. */
  leading?: ReactNode;
  onPress?: () => void;
  /** False when what's inside is reached on its own, such as a switch. */
  accessible?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
};

/**
 * The container Material 3 gives each row of a contained list: its own
 * surface, `LIST_GAP` from the next, with wide corners at the ends of its
 * group. Pressing it, or choosing it, rounds all its corners.
 *
 * In a plain list it has no surface: it runs past the margins to the edges,
 * so its pressed state does too, and a hairline starting at its text sets it
 * off from the row above.
 */
export function ListContainer({
  position,
  selected = false,
  leading,
  onPress,
  accessible = true,
  accessibilityLabel,
  accessibilityHint,
  testID,
  style,
  children,
}: Props) {
  const { colors } = useTheme();
  const plain = useContext(PlainListContext);
  const [pressed, setPressed] = useState(false);
  // A press can take its own action away, while what it started runs. Nothing
  // says when that press ends, and the row would stay lit.
  if (pressed && !onPress) setPressed(false);
  const { container, brandTint } = colors.background;
  const shape = plain
    ? null
    : listItemShape(pressed || selected ? "only" : position);
  const surface = plain
    ? [styles.plain, style]
    : [
        styles.row,
        styles.contained,
        { backgroundColor: selected ? brandTint : container },
        shape,
        transition,
        style,
      ];
  const divided = position === "middle" || position === "last";
  const content = plain ? (
    <>
      {leading}
      <View
        style={[
          styles.row,
          styles.beside,
          divided && {
            borderTopWidth: 1,
            borderTopColor: colors.border.default,
          },
        ]}
      >
        {children}
      </View>
    </>
  ) : (
    <>
      {leading}
      {children}
    </>
  );
  if (!onPress) {
    return (
      <Animated.View
        accessible={accessible}
        accessibilityLabel={accessibilityLabel}
        testID={testID}
        style={surface}
      >
        {content}
      </Animated.View>
    );
  }
  return (
    <AnimatedPressable
      accessible
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={selected ? { selected } : undefined}
      onPress={onPress}
      unstable_pressDelay={PRESS_DELAY}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      android_ripple={{
        color: pressedColor(colors.text.primary),
        foreground: true,
      }}
      testID={testID}
      style={surface}
    >
      {content}
      {pressed && Platform.OS !== "android" ? (
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            shape,
            { backgroundColor: colors.text.primary, opacity: PRESSED },
          ]}
        />
      ) : null}
    </AnimatedPressable>
  );
}

/**
 * Also when a row beside it leaves, and it becomes its group's end. Its colour
 * isn't animated: switching to dark, rows would turn before the screen does.
 */
const transition: CSSTransitionProperties<ViewStyle> = {
  transitionProperty: [
    "borderTopLeftRadius",
    "borderTopRightRadius",
    "borderBottomLeftRadius",
    "borderBottomRightRadius",
  ],
  transitionDuration: motion.duration.fast,
  transitionTimingFunction: cssEasing.out,
};

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    paddingVertical: space[2.5],
  },
  contained: {
    paddingHorizontal: space[4],
    borderCurve: "continuous",
    // Only Android's ripple needs cutting to the corners. On iOS it would give
    // every row a mask, drawn off-screen again for each frame of a scroll.
    overflow: Platform.OS === "android" ? "hidden" : "visible",
  },
  plain: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    marginHorizontal: -layout.screenPadding,
    paddingHorizontal: layout.screenPadding,
  },
  beside: { flex: 1, alignSelf: "stretch" },
});
