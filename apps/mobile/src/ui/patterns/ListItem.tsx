// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type TextStyle } from "react-native";

import { useStacked } from "../hooks/useStacked";
import {
  LEADING,
  ListContainer,
  ONE_LINE,
  TWO_LINE,
  type ListPosition,
} from "../internal/ListContainer";
import { useTheme } from "../theme/ThemeProvider";
import { Emoji } from "../primitives/Emoji";
import { Icon, type UntitledIcon } from "../primitives/Icon";
import { Text } from "../primitives/Text";
import { radius, space } from "../tokens";

export type ListItemProps = {
  /** An Untitled UI icon, or a category's emoji. */
  icon: UntitledIcon | string;
  position: ListPosition;
  /** A small line over the title: which of several places it's from. */
  overline?: string;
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

/**
 * A row of a list (transactions, nudges, what needs attention), as Material 3 lays out a
 * contained one (`ListContainer`). A round 40 container leads it, and it's at
 * least 72 high with a second line and 88 with a third. Long text is cut
 * short: a tap leads to all of it.
 *
 * A group is a day, or whatever else a `ListSubheader` names. Details,
 * settings and choices, which show all their text, are `ListRow`s in a
 * `ListGroup` instead.
 */
export function ListItem({
  icon,
  position,
  overline,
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
  const top = stacked || supportingLines > 1 || Boolean(overline);
  return (
    <ListContainer
      position={position}
      onPress={onPress}
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      style={[
        { minHeight: supporting ? TWO_LINE : ONE_LINE },
        top && styles.top,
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
        {overline ? (
          <Text
            variant="labelSmall"
            tone="secondary"
            numberOfLines={stacked ? undefined : 1}
          >
            {overline}
          </Text>
        ) : null}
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
    </ListContainer>
  );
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
