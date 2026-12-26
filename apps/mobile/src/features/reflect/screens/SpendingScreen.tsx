// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { SpendingBy } from "@monimata/shared-types";
import { useRouter } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { Tag01 } from "@untitledui/icons/Tag01";

import { currentMonth, type Month } from "@/features/plan/month";
import { useHistoryCount } from "@/features/review";
import { usePlanCurrency } from "@/lib/plan/currentPlan";
import { ChipGroup, ListItem, Text, space, useTheme } from "@/ui";

import { useSpending } from "../api/reports";
import { AmountChart } from "../components/AmountChart";
import { ReportLayout } from "../components/ReportLayout";
import { ReportRows, type Picked } from "../components/ReportRows";
import { Understanding } from "../components/Understanding";
import { useReportFilter } from "../hooks/useReportFilter";
import { shownOf, type Range } from "../periods";
import { paramsOf } from "../subject";

const BY = [
  { value: "category", label: "By category", testID: "by-category" },
  { value: "merchant", label: "By merchant", testID: "by-merchant" },
] as const satisfies readonly {
  value: SpendingBy;
  label: string;
  testID: string;
}[];

/**
 * Spending (Figma 172:45876): a bar for each month, and where the money of the
 * chosen one, or of all of them, went. It opens on this month, as the card
 * that leads here shows it.
 */
export function SpendingScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const currency = usePlanCurrency();
  const filter = useReportFilter();
  const { scope } = filter;
  const [range, setRange] = useState<Range>("6");
  const [by, setBy] = useState<SpendingBy>("category");
  const [chosen, setChosen] = useState<Month | null>(() => currentMonth());
  const query = useSpending(range, scope, by);
  const report = query.data;
  const unsorted = useHistoryCount();
  const shown = report ? shownOf(report, chosen) : null;

  const open = (row: Picked) =>
    router.push({
      pathname: "/spending/on",
      params: paramsOf({
        name: row.name,
        range,
        month: shown?.period.month ?? null,
        scope: row.merchant
          ? { ...scope, merchant: row.merchant }
          : {
              accountIds: scope.accountIds,
              categoryIds: row.categoryId ? [row.categoryId] : [],
              uncategorised: row.categoryId === null,
            },
      }),
    });

  return (
    <ReportLayout
      title="Spending"
      query={query}
      range={range}
      onRange={setRange}
      filter={filter}
      testID="spending"
    >
      {report && shown ? (
        <>
          <AmountChart
            months={report.months.map((m) => ({
              month: m.month,
              amount: m.spent,
            }))}
            title={shown.title}
            amount={shown.period.spent}
            average={report.average}
            currency={currency}
            chosen={chosen}
            onChoose={setChosen}
          />
          {unsorted > 0 && !filter.narrowed ? (
            <SortHistory
              count={unsorted}
              onPress={() => router.push("/sort-history")}
            />
          ) : null}
          <View style={styles.list}>
            <ChipGroup
              options={BY}
              value={by}
              onChange={setBy}
              accessibilityLabel="Break it down"
            />
            {report.by !== by ? (
              <ActivityIndicator
                accessibilityLabel="Loading"
                color={colors.text.secondary}
                style={styles.loading}
              />
            ) : shown.period.rows.length > 0 ? (
              <ReportRows
                rows={shown.period.rows}
                rest={shown.period.rest}
                by={by}
                currency={currency}
                onPick={open}
              />
            ) : (
              <Text tone="secondary" style={styles.nothing}>
                {filter.narrowed
                  ? "Nothing spent here that matches your filter."
                  : "Nothing spent here."}
              </Text>
            )}
          </View>
          <Understanding
            title="Understanding spending"
            paragraphs={[
              "Each bar is what you spent in a month. Tap one to see where that month's money went, and tap it again to see all the months together.",
              "Moving money between your own accounts isn't spending, so transfers are left out. When money comes back as a refund, it's taken off the category it was spent from.",
              "The dashed line is your monthly average. It leaves out this month, which isn't over, and the first one, which may have begun before MoniMata had your transactions.",
            ]}
          />
        </>
      ) : null}
    </ReportLayout>
  );
}

/** Shown while there's history these figures can't place. */
function SortHistory({
  count,
  onPress,
}: {
  count: number;
  onPress: () => void;
}) {
  const title = "Sort your history";
  const line =
    count === 1
      ? "1 past transaction has no category"
      : `${count} past transactions have no category`;
  return (
    <ListItem
      icon={Tag01}
      position="only"
      title={title}
      supporting={line}
      accessibilityLabel={`${title}. ${line}`}
      onPress={onPress}
      testID="sort-history"
    />
  );
}

const styles = StyleSheet.create({
  list: { gap: space[4] },
  loading: { marginVertical: space[10] },
  nothing: { textAlign: "center", marginVertical: space[6] },
});
