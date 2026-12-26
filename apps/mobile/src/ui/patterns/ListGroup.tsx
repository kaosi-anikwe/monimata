// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Children, isValidElement, useContext, type ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import {
  LIST_GAP,
  ListPositionContext,
  PlainListContext,
  positionOf,
} from "../internal/ListContainer";
import { Text } from "../primitives/Text";
import { space } from "../tokens";

export type ListGroupProps = {
  /** Section title above the rows ("Details", "Quiet hours"). */
  title?: string;
  /** Trailing element beside the title ("View detail"). */
  titleAccessory?: ReactNode;
  /**
   * Rows straight on what's behind them, with hairlines between, in place of
   * containers with gaps. A group on a sheet always is, since the sheet is a
   * container already.
   */
  plain?: boolean;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
};

/**
 * A group of rows with an optional section title. Each row is its own
 * container with a gap to the next, as Material 3 lays out a contained list,
 * or in a `plain` group has none. The rows (`ListRow`, `SettingRow`) learn
 * their place here, which their corners and hairlines follow.
 */
export function ListGroup({
  title,
  titleAccessory,
  plain = false,
  children,
  style,
}: ListGroupProps) {
  const inherited = useContext(PlainListContext);
  const isPlain = plain || inherited;
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <View style={[styles.section, style]}>
      {title ? (
        <View style={styles.header}>
          <Text variant="titleMedium" accessibilityRole="header">
            {title}
          </Text>
          {titleAccessory}
        </View>
      ) : null}
      <PlainListContext.Provider value={isPlain}>
        <View style={isPlain ? undefined : styles.rows}>
          {rows.map((row, i) => (
            <ListPositionContext.Provider
              key={row.key ?? i}
              value={positionOf(i, rows.length)}
            >
              {row}
            </ListPositionContext.Provider>
          ))}
        </View>
      </PlainListContext.Provider>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space[2.5] },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space[3],
  },
  rows: { gap: LIST_GAP },
});
