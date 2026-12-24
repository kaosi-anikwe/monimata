import { Children, isValidElement, type ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import {
  LIST_GAP,
  ListJoinedContext,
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
  /**
   * True (default): a gap between rows, each its own container. False: one
   * unbroken surface, for a few rows that read as one thing.
   */
  segmented?: boolean;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
};

/**
 * A group of rows with an optional section title. Each row is its own
 * container with a gap to the next, as Material 3 lays out a contained list,
 * unless `segmented` is false; the rows (`ListRow`, `SettingRow`) learn their place here, which their
 * corners follow.
 */
export function ListGroup({
  title,
  titleAccessory,
  segmented = true,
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
      <ListJoinedContext.Provider value={!segmented}>
        <View style={segmented ? styles.rows : undefined}>
          {rows.map((row, i) => (
            <ListPositionContext.Provider
              key={row.key ?? i}
              value={positionOf(i, rows.length)}
            >
              {row}
            </ListPositionContext.Provider>
          ))}
        </View>
      </ListJoinedContext.Provider>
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
