import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { Text, space } from "@/ui";

type Props = {
  /** What it is on the chart: a `ChartKey` or `AverageKey`. */
  mark?: ReactNode;
  label: string;
  /** The figure: an `Amount`, or text. */
  children: ReactNode;
  testID?: string;
};

/** A figure of a report and what it is, heard as one. */
export function FigureRow({ mark, label, children, testID }: Props) {
  return (
    <View style={styles.row} accessible testID={testID}>
      {mark}
      <Text variant="bodyLarge" style={styles.label}>
        {label}
      </Text>
      {typeof children === "string" ? (
        <Text variant="bodyLarge">{children}</Text>
      ) : (
        children
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    // At large text the figure goes under its label.
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: space[3],
  },
  label: { flexGrow: 1, flexShrink: 1 },
});
