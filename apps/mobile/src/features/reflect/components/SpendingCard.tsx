// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { SpendingPeriod } from "@monimata/shared-types";
import { useMemo } from "react";
import { StyleSheet, View } from "react-native";

import { segmentColour } from "@/features/accounts/components/NetWorthCard";
import { Text, radius, sizes, space, useTheme } from "@/ui";

import { percent, slicesOf } from "../slices";
import { ReportCard } from "./ReportCard";

type Props = {
  spending: SpendingPeriod;
  onPress: () => void;
};

/**
 * Where the month's money went: one bar split between its largest categories,
 * with their names and shares (Figma 160:45156).
 */
export function SpendingCard({ spending, onPress }: Props) {
  const { colors } = useTheme();
  const slices = useMemo(() => slicesOf(spending.rows), [spending.rows]);
  const said = slices.map((s) => `${s.name}, ${percent(s.share)}`).join("; ");
  return (
    <ReportCard
      title="Spending"
      accessibilityLabel={`Spending. ${said || "Nothing spent yet this month"}`}
      onPress={onPress}
      testID="spending-card"
    >
      <View style={styles.bar}>
        {slices.length === 0 ? (
          <View
            style={[
              styles.segment,
              { flexGrow: 1, backgroundColor: colors.background.track },
            ]}
          />
        ) : (
          slices.map((slice, i) => (
            <View
              key={slice.key}
              style={[
                styles.segment,
                {
                  flexGrow: slice.share,
                  backgroundColor: segmentColour(colors, i),
                },
              ]}
            />
          ))
        )}
      </View>
      {slices.length === 0 ? (
        <Text variant="bodyMedium" tone="secondary">
          Nothing spent yet this month
        </Text>
      ) : (
        <View style={styles.legend}>
          {slices.map((slice, i) => (
            <View key={slice.key} style={styles.name}>
              <View
                style={[
                  styles.dot,
                  { backgroundColor: segmentColour(colors, i) },
                ]}
              />
              <Text
                variant="bodyMedium"
                tone="secondary"
                style={styles.shrink}
              >{`${slice.name} ${percent(slice.share)}`}</Text>
            </View>
          ))}
        </View>
      )}
    </ReportCard>
  );
}

const DOT = 8;

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    height: sizes.progress.md,
    gap: 2,
    borderRadius: radius.full,
    overflow: "hidden",
  },
  // A share too small to draw still shows.
  segment: { minWidth: 2, borderRadius: 2 },
  legend: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: space[4],
    rowGap: space[1],
  },
  name: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[1.5],
    maxWidth: "100%",
  },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2 },
  shrink: { flexShrink: 1 },
});
