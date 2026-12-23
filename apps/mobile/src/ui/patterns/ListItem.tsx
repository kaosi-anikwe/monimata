import type { ReactNode } from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type TextStyle,
} from "react-native";

import { useStacked } from "../hooks/useStacked";
import { useTheme } from "../theme/ThemeProvider";
import { Emoji } from "../primitives/Emoji";
import { Icon, type UntitledIcon } from "../primitives/Icon";
import { Text } from "../primitives/Text";
import { layout, radius, space } from "../tokens";

export type ListItemProps = {
  /** An Untitled UI icon, or a category's emoji. */
  icon: UntitledIcon | string;
  title: string;
  /** Bolder, for something unread. */
  emphasized?: boolean;
  /** Lines the title may take before it's cut short. */
  titleLines?: number;
  supporting?: string | null;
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

/** Material's sizes: the leading container, and the least height per kind. */
const LEADING = 40;
const ONE_LINE = 56;
const TWO_LINE = 72;
/** How strongly the content's colour shows over a pressed row. */
const PRESSED = 0.1;

/**
 * A row of a long list (transactions, nudges), as Material 3 lays one out:
 * edge to edge with 16 at its sides, a round 40 container leading it, at
 * least 72 high with a second line and 88 with a third, and the whole row
 * showing a press. No dividers: the leading icons and the space keep rows
 * apart.
 *
 * Give its list no side padding. A few rows of settings or choices in a card
 * are `ListRow`s in a `ListGroup` instead.
 */
export function ListItem({
  icon,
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
  const stateLayer = Platform.OS === "android" ? null : colors.text.primary;
  return (
    <Pressable
      accessible
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={accessibilityLabel}
      disabled={!onPress}
      onPress={onPress}
      android_ripple={{ color: fade(colors.text.primary), foreground: true }}
      testID={testID}
      style={[
        styles.row,
        { minHeight: supporting ? TWO_LINE : ONE_LINE },
        top && styles.top,
      ]}
    >
      {({ pressed }) => (
        <>
          <View
            importantForAccessibility="no-hide-descendants"
            style={[
              styles.leading,
              { backgroundColor: colors.background.subtle },
            ]}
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
          {pressed && stateLayer ? (
            <View
              pointerEvents="none"
              style={[
                StyleSheet.absoluteFill,
                { backgroundColor: stateLayer, opacity: PRESSED },
              ]}
            />
          ) : null}
        </>
      )}
    </Pressable>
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

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[4],
    paddingHorizontal: layout.screenPadding,
    paddingVertical: space[2],
  },
  top: { alignItems: "flex-start", paddingVertical: space[3] },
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
    paddingHorizontal: layout.screenPadding,
    paddingTop: space[4],
    paddingBottom: space[2],
  },
});
