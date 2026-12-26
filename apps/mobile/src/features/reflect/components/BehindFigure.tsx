// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { UseQueryResult } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { useMemo } from "react";
import { StyleSheet, View } from "react-native";

import { longMonthLabel, type Month } from "@/features/plan/month";
import {
  usePlanAccounts,
  type TransactionPages,
} from "@/features/transactions/api/transactions";
import { TransactionList } from "@/features/transactions/components/TransactionList";
import { usePlanCurrency } from "@/lib/plan/currentPlan";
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

import { RANGES, type Range } from "../periods";
import { AmountChart } from "./AmountChart";
import { ReportState } from "./ReportState";

type Props = {
  name: string;
  query: Pick<UseQueryResult, "isError" | "error" | "fetchStatus" | "refetch">;
  /** Null until it's loaded. */
  report: {
    months: readonly { month: string | null; amount: number }[];
    average: number | null;
    /** What's on show, and the month it is; null for all of them. */
    title: string;
    amount: number;
    month: Month | null;
  } | null;
  list: TransactionPages;
  range: Range;
  onRange: (range: Range) => void;
  chosen: Month | null;
  onChoose: (month: Month | null) => void;
  /** Titles a month without any: "Nothing spent here". */
  nothing: string;
};

/**
 * One row of a report by itself: a bar for each month, and the transactions
 * behind the ones on show.
 */
export function BehindFigure({
  name,
  query,
  report,
  list,
  range,
  onRange,
  chosen,
  onChoose,
  nothing,
}: Props) {
  const { colors } = useTheme();
  const online = useOnline();
  const currency = usePlanCurrency();
  const accounts = usePlanAccounts();
  const accountNames = useMemo(
    () => new Map((accounts.data ?? []).map((a) => [a.id, a.name])),
    [accounts.data],
  );
  const eye = useHideAmountsAction();
  const header = (
    <Stack.Screen
      options={{
        ...stackHeader(colors, name),
        ...headerActions(colors, [eye]),
      }}
    />
  );
  const screen = [styles.screen, { backgroundColor: colors.background.screen }];

  if (!report) {
    return (
      <View style={[screen, styles.waiting]}>
        {header}
        <ReportState query={query} />
      </View>
    );
  }
  return (
    <View style={screen}>
      {header}
      <TransactionList
        list={list}
        accountNames={accountNames}
        empty={{
          title: nothing,
          body: report.month
            ? `There was nothing in ${longMonthLabel(report.month)}.`
            : "Try looking further back.",
        }}
        header={
          <View style={styles.header}>
            <SegmentedPill
              options={RANGES}
              value={range}
              onChange={onRange}
              accessibilityLabel="How far back"
            />
            {!online ? (
              <OfflineNote>
                Offline. These are your last saved figures.
              </OfflineNote>
            ) : null}
            <AmountChart
              months={report.months}
              title={report.title}
              amount={report.amount}
              average={report.average}
              currency={currency}
              chosen={chosen}
              onChoose={onChoose}
            />
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  waiting: { padding: layout.screenPadding },
  header: { gap: layout.sectionGap, paddingBottom: space[2] },
});
