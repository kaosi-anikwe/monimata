import { Children, Fragment, isValidElement, type ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { Card } from "../primitives/Card";
import { Divider } from "../primitives/Divider";
import { Text } from "../primitives/Text";
import { space } from "../tokens";

export type ListGroupProps = {
  /** Section title above the card ("Cash", "Today"). */
  title?: string;
  /** Trailing element beside the title ("View detail"). */
  titleAccessory?: ReactNode;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
};

/** Outlined card of rows separated by dividers, with an optional section title. */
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
      <Card style={styles.card}>
        {rows.map((row, i) => (
          <Fragment key={row.key ?? i}>
            {i > 0 && <Divider style={styles.divider} />}
            {row}
          </Fragment>
        ))}
      </Card>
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
  card: { paddingVertical: space[2] },
  divider: { marginVertical: space[1] },
});
