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
import { motion, radius, space } from "../tokens";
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
/** How strongly the content's colour shows over a pressed row. */
const PRESSED = 0.1;

/** A row's place in the ListGroup around it; null outside one. */
export const ListPositionContext = createContext<ListPosition | null>(null);

/** Whether the group is one surface, its rows with no gap or corners between. */
export const ListJoinedContext = createContext(false);

/** Whether rows are on a sheet, whose own colour hides theirs in dark mode. */
export const OnSheetContext = createContext(false);

/** What a contained row's leading icon, emoji or logo sits on. */
export function useLeadingTile(): ViewStyle | null {
  const { colors } = useTheme();
  const onSheet = useContext(OnSheetContext);
  const position = useContext(ListPositionContext);
  if (position === null) return null;
  return {
    width: LEADING,
    height: LEADING,
    borderRadius: radius.full,
    backgroundColor: onSheet
      ? colors.background.sheet
      : colors.background.screen,
  };
}

/** A row's corners: wide at its group's ends, tight between rows. */
export function listItemShape(position: ListPosition, joined = false) {
  const inner = joined ? 0 : radius.xs;
  const top = position === "first" || position === "only" ? radius.lg : inner;
  const bottom = position === "last" || position === "only" ? radius.lg : inner;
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
  /** The chosen one: tinted, with all its corners wide. */
  selected?: boolean;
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
 * group. Pressing it, or choosing it, rounds all its corners. In a joined
 * group it keeps to the one surface instead.
 */
export function ListContainer({
  position,
  selected = false,
  onPress,
  accessible = true,
  accessibilityLabel,
  accessibilityHint,
  testID,
  style,
  children,
}: Props) {
  const { colors } = useTheme();
  const onSheet = useContext(OnSheetContext);
  const joined = useContext(ListJoinedContext);
  const [pressed, setPressed] = useState(false);
  const { container, containerOnSheet, brandTint } = colors.background;
  const surface = [
    styles.row,
    {
      backgroundColor: selected
        ? brandTint
        : onSheet
          ? containerOnSheet
          : container,
    },
    listItemShape(!joined && (pressed || selected) ? "only" : position, joined),
    transition,
    style,
  ];
  if (!onPress) {
    return (
      <Animated.View
        accessible={accessible}
        accessibilityLabel={accessibilityLabel}
        testID={testID}
        style={surface}
      >
        {children}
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
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      android_ripple={{ color: fade(colors.text.primary), foreground: true }}
      testID={testID}
      style={surface}
    >
      {children}
      {pressed && Platform.OS !== "android" ? (
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: colors.text.primary, opacity: PRESSED },
          ]}
        />
      ) : null}
    </AnimatedPressable>
  );
}

/** A "#RRGGBB" colour at the pressed state's strength. */
function fade(hex: string): string {
  return `${hex}${Math.round(PRESSED * 255)
    .toString(16)
    .padStart(2, "0")}`;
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
    paddingHorizontal: space[4],
    paddingVertical: space[2.5],
    borderCurve: "continuous",
    overflow: "hidden",
  },
});
