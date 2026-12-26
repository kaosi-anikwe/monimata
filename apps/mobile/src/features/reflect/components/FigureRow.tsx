// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { Text, space } from "@/ui";

type Props = {
  /** What it is on the chart: a `ChartKey` or `AverageKey`. */
  mark?: ReactNode;
  label: string;
  /** What it comes to another way, under its label. */
  detail?: ReactNode;
  /** The figure: an `Amount`, or text. */
  children: ReactNode;
  testID?: string;
};

/** A figure of a report and what it is, heard as one. */
export function FigureRow({ mark, label, detail, children, testID }: Props) {
  return (
    <View style={styles.row} accessible testID={testID}>
      {mark}
      <View style={styles.label}>
        <Text variant="bodyLarge">{label}</Text>
        {detail ? (
          <Text variant="bodyMedium" tone="secondary">
            {detail}
          </Text>
        ) : null}
      </View>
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
