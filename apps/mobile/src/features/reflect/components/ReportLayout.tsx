// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { UseQueryResult } from "@tanstack/react-query";
import { Stack } from "expo-router";
import type { ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";

import { useOnline } from "@/lib/query/online";
import {
  OfflineNote,
  SegmentedPill,
  headerActions,
  layout,
  space,
  stackHeader,
  useHideAmountsAction,
  useTheme,
} from "@/ui";

import type { useReportFilter } from "../hooks/useReportFilter";
import { RANGES, type Range } from "../periods";
import { ReportState } from "./ReportState";

type Props = {
  title: string;
  query: Pick<
    UseQueryResult,
    "data" | "isError" | "error" | "fetchStatus" | "refetch"
  >;
  /** How far back it goes, for one with months. */
  range?: Range;
  onRange?: (range: Range) => void;
  filter?: ReturnType<typeof useReportFilter>;
  /** False for one that has no amounts to hide. */
  hasAmounts?: boolean;
  /** The report, once there is one. */
  children: ReactNode;
  testID: string;
};

/** A report's screen: how far back it goes, its filter, and the report. */
export function ReportLayout({
  title,
  query,
  range,
  onRange,
  filter,
  hasAmounts = true,
  children,
  testID,
}: Props) {
  const eye = useHideAmountsAction();
  const { colors } = useTheme();
  const online = useOnline();
  return (
    <View
      style={[styles.screen, { backgroundColor: colors.background.screen }]}
    >
      <Stack.Screen
        options={{
          ...stackHeader(colors, title),
          ...headerActions(colors, [
            ...(hasAmounts ? [eye] : []),
            ...(filter ? [filter.action] : []),
          ]),
        }}
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        testID={testID}
      >
        {range && onRange ? (
          <SegmentedPill
            options={RANGES}
            value={range}
            onChange={onRange}
            accessibilityLabel="How far back"
          />
        ) : null}
        {!online && query.data ? (
          <OfflineNote>Offline. These are your last saved figures.</OfflineNote>
        ) : null}
        {filter?.line}
        {query.data ? children : <ReportState query={query} />}
      </ScrollView>
      {filter?.sheet}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    padding: layout.screenPadding,
    paddingTop: space[2],
    paddingBottom: space[12],
    gap: layout.sectionGap,
  },
});
