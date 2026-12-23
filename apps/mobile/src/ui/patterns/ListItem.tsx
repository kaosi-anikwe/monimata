import { useState, type ReactNode } from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import Animated, {
  type CSSTransitionProperties,
} from "react-native-reanimated";

import { useStacked } from "../hooks/useStacked";
import { cssEasing } from "../internal/motion";
import { useTheme } from "../theme/ThemeProvider";
import { Emoji } from "../primitives/Emoji";
import { Icon, type UntitledIcon } from "../primitives/Icon";
import { Text } from "../primitives/Text";
import { motion, radius, space } from "../tokens";

export type ListItemProps = {
  /** An Untitled UI icon, or a category's emoji. */
  icon: UntitledIcon | string;
  position: ListPosition;
  title: string;
  /** Bolder, for something unread. */
  emphasized?: boolean;
  /** Lines the title may take before it's cut short. */
  titleLines?: number;
  /** Text, which may hold an Amount. */
  supporting?: ReactNode;
  supportingTone?: "secondary" | "danger";
  /** Two make it Material's three-line item, aligned to the top. */
  supportingLines?: 1 | 2;
  /** An amount or a time. */
  trailing?: ReactNode;
  onPress?: () => void;
  /** The whole row, read as one. */
  accessibilityLabel: string;
  testID?: string;
};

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
const LEADING = 40;
const ONE_LINE = 56;
const TWO_LINE = 72;
/** How strongly the content's colour shows over a pressed row. */
const PRESSED = 0.1;

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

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

/**
 * A row of a list (transactions, nudges, what needs attention), as Material 3 lays out a
 * contained one: each row its own container, `LIST_GAP` from the next, with
 * wide corners at the ends of a group. A round 40 container leads it, it's at
 * least 72 high with a second line and 88 with a third, and pressing it
 * rounds all its corners.
 *
 * A group is a day, or whatever else a `ListSubheader` names. A few rows of
 * settings or choices in a card are `ListRow`s in a `ListGroup` instead.
 */
export function ListItem({
  icon,
  position,
  title,
  emphasized = false,
  titleLines = 1,
  supporting,
  supportingTone = "secondary",
  supportingLines = 1,
  trailing,
  onPress,
  accessibilityLabel,
  testID,
}: ListItemProps) {
  const { colors } = useTheme();
  // At large text sizes nothing is cut short, and what trails goes under.
  const stacked = useStacked();
  const top = stacked || supportingLines > 1;
  const [pressed, setPressed] = useState(false);
  return (
    <AnimatedPressable
      accessible
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={accessibilityLabel}
      disabled={!onPress}
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      android_ripple={{ color: fade(colors.text.primary), foreground: true }}
      testID={testID}
      style={[
        styles.row,
        {
          minHeight: supporting ? TWO_LINE : ONE_LINE,
          backgroundColor: colors.background.container,
        },
        top && styles.top,
        listItemShape(pressed ? "only" : position),
        shapeTransition,
      ]}
    >
      <View
        importantForAccessibility="no-hide-descendants"
        style={[styles.leading, { backgroundColor: colors.background.screen }]}
      >
        {typeof icon === "string" ? (
          <Emoji emoji={icon} box={LEADING} size={20} />
        ) : (
          <Icon icon={icon} size="md" tone="secondary" />
        )}
      </View>
      <View style={styles.text}>
        <Text
          variant={emphasized ? "bodyLargeEmphasized" : "bodyLarge"}
          numberOfLines={stacked ? undefined : titleLines}
        >
          {title}
        </Text>
        {supporting ? (
          <Text
            variant="bodyMedium"
            tone={supportingTone}
            numberOfLines={stacked ? undefined : supportingLines}
          >
            {supporting}
          </Text>
        ) : null}
        {stacked && trailing ? (
          <View style={styles.under}>{trailing}</View>
        ) : null}
      </View>
      {stacked ? null : trailing}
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

/** The heading over some of a list's rows: a day, "Waiting to send". */
export function ListSubheader({
  children,
  style,
}: {
  children: string;
  style?: StyleProp<TextStyle>;
}) {
  return (
    <Text
      variant="titleSmall"
      tone="secondary"
      accessibilityRole="header"
      style={[styles.subheader, style]}
    >
      {children}
    </Text>
  );
}

/** Also when a row beside it leaves, and it becomes its group's end. */
const shapeTransition: CSSTransitionProperties<ViewStyle> = {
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
  top: { alignItems: "flex-start" },
  leading: {
    width: LEADING,
    height: LEADING,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  text: { flex: 1, gap: space[0.5] },
  under: { alignSelf: "flex-start" },
  subheader: {
    paddingTop: space[4],
    paddingBottom: space[2],
  },
});
