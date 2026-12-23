import { Children, isValidElement, type ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import {
  LIST_GAP,
  ListPositionContext,
  positionOf,
} from "../internal/ListContainer";
import { Text } from "../primitives/Text";
import { space } from "../tokens";

export type ListGroupProps = {
  /** Section title above the rows ("Details", "Quiet hours"). */
  title?: string;
  /** Trailing element beside the title ("View detail"). */
  titleAccessory?: ReactNode;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
};

/**
 * A group of rows with an optional section title. Each row is its own
 * container with a gap to the next, as Material 3 lays out a contained list;
 * the rows (`ListRow`, `SettingRow`) learn their place here, which their
 * corners follow.
 */
export function ListGroup({
  title,
  titleAccessory,
  children,
  style,
}: ListGroupProps) {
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
      <View style={styles.rows}>
        {rows.map((row, i) => (
          <ListPositionContext.Provider
            key={row.key ?? i}
            value={positionOf(i, rows.length)}
          >
            {row}
          </ListPositionContext.Provider>
        ))}
      </View>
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
