// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { FlowAverage } from "@monimata/shared-types";
import { CoinsStacked01 } from "@untitledui/icons/CoinsStacked01";
import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import {
  currentMonth,
  longMonthLabel,
  type Month,
} from "@/features/plan/month";
import { shortMoney } from "@/lib/money/format";
import { useMoneyText } from "@/lib/money/useMoneyText";
import { usePlanCurrency } from "@/lib/plan/currentPlan";
import { Amount, BarChart, ChartKey, Text, space } from "@/ui";

import { useIncomeAndSpending } from "../api/reports";
import { FigureRow } from "../components/FigureRow";
import { ReportLayout } from "../components/ReportLayout";
import { ReportRows, type Picked } from "../components/ReportRows";
import { Understanding } from "../components/Understanding";
import { useReportFilter } from "../hooks/useReportFilter";
import { columnOf, shownOf, type Range } from "../periods";
import { hasCategories } from "../scope";
import { percent } from "../slices";
import { paramsOf } from "../subject";

/**
 * Income and spending: two bars for each month and a line for what was left
 * over, then what it comes to on average, and who paid. A filter by category
 * only narrows the spending, so what's left over isn't shown with one.
 */
export function IncomeAndSpendingScreen() {
  const router = useRouter();
  const currency = usePlanCurrency();
  const { hidden, spoken } = useMoneyText(currency);
  const filter = useReportFilter();
  const { scope } = filter;
  const [range, setRange] = useState<Range>("6");
  const [chosen, setChosen] = useState<Month | null>(() => currentMonth());
  const query = useIncomeAndSpending(range, scope);
  const report = query.data;
  const shown = report ? shownOf(report, chosen) : null;
  const partial = hasCategories(scope);

  const open = (row: Picked) =>
    router.push({
      pathname: "/income-and-spending/from",
      params: paramsOf({
        name: row.name,
        range,
        month: shown?.period.month ?? null,
        scope: {
          accountIds: scope.accountIds,
          categoryIds: [],
          uncategorised: false,
          merchant: row.merchant ?? undefined,
        },
      }),
    });

  return (
    <ReportLayout
      title="Income and spending"
      query={query}
      range={range}
      onRange={setRange}
      filter={filter}
      testID="income-and-spending"
    >
      {report && shown ? (
        <>
          <View style={styles.chart}>
            <View style={styles.figures} accessibilityLiveRegion="polite">
              <Text
                variant="bodyMedium"
                tone="secondary"
                testID="report-period"
              >
                {shown.title}
              </Text>
              <FigureRow
                mark={<ChartKey mark="lime" />}
                label="Income"
                testID="report-income"
              >
                <Amount amount={shown.period.income} currency={currency} />
              </FigureRow>
              <FigureRow
                mark={<ChartKey mark="slate" />}
                label="Spending"
                detail={
                  <>
                    <Amount
                      amount={shown.period.spent_a_day}
                      currency={currency}
                      variant="bodyMedium"
                      tone="secondary"
                    />{" "}
                    a day
                  </>
                }
                testID="report-spent"
              >
                <Amount amount={shown.period.spent} currency={currency} />
              </FigureRow>
              {partial ? null : (
                <FigureRow
                  mark={<ChartKey mark="line" />}
                  label="Left over"
                  detail={
                    shown.period.kept !== null && shown.period.kept > 0
                      ? `${percent(shown.period.kept)} of your income`
                      : undefined
                  }
                  testID="report-left"
                >
                  <Amount
                    amount={shown.period.left}
                    currency={currency}
                    variant="bodyLargeEmphasized"
                    tone={shown.period.left < 0 ? "danger" : "primary"}
                  />
                </FigureRow>
              )}
            </View>
            <BarChart
              columns={report.months.flatMap((m) =>
                m.month
                  ? [
                      {
                        ...columnOf(m.month),
                        values: [m.income, m.spent],
                        // Nothing is known before the first transaction.
                        line:
                          partial || m.month < (report.first_month ?? "")
                            ? null
                            : m.left,
                        accessibilityLabel: `${longMonthLabel(m.month)}, income ${spoken(m.income)}, spending ${spoken(m.spent)}`,
                      },
                    ]
                  : [],
              )}
              series={["lime", "slate"]}
              selected={chosen}
              onSelect={setChosen}
              formatTick={(value) => (hidden ? "" : shortMoney(value))}
              testID="report-chart"
            />
            {partial ? (
              <Text variant="bodyMedium" tone="secondary">
                Income has no category, so your filter only changes the
                spending.
              </Text>
            ) : null}
          </View>
          {report.average ? (
            <Averages
              average={report.average}
              partial={partial}
              currency={currency}
            />
          ) : null}
          {shown.period.rows.length > 0 ? (
            <View style={styles.section}>
              <Text variant="titleMedium" accessibilityRole="header">
                Who paid you
              </Text>
              <ReportRows
                rows={shown.period.rows}
                rest={shown.period.rest}
                by="merchant"
                icon={CoinsStacked01}
                currency={currency}
                onPick={open}
              />
            </View>
          ) : null}
          <Understanding
            title="Understanding income and spending"
            paragraphs={[
              "Income is money that came in, such as your salary. Spending is what went out. Moving money between your own accounts is neither, and a refund is taken off your spending.",
              "The line is what was left over each month. Where it's below zero, you spent more than came in.",
              "The averages leave out this month, which isn't over, and the first one, which may have begun before MoniMata had your transactions.",
            ]}
          />
        </>
      ) : null}
    </ReportLayout>
  );
}

/** What a month comes to, and whether that's more or less than comes in. */
function Averages({
  average,
  partial,
  currency,
}: {
  average: FlowAverage;
  partial: boolean;
  currency: string;
}) {
  return (
    <View style={styles.figures} testID="report-average">
      <Text
        variant="titleMedium"
        accessibilityRole="header"
        style={styles.heading}
      >
        Monthly average
      </Text>
      {partial ? null : (
        <Text variant="bodyMedium" tone="secondary" testID="report-verdict">
          {average.left === 0
            ? "On average, you spend what you make."
            : `On average, you're spending ${average.left > 0 ? "less" : "more"} than you make.`}
        </Text>
      )}
      <FigureRow label="Income">
        <Amount amount={average.income} currency={currency} />
      </FigureRow>
      <FigureRow label="Spending">
        <Amount amount={average.spent} currency={currency} />
      </FigureRow>
      {partial ? null : (
        <FigureRow label="Left over">
          <Amount
            amount={average.left}
            currency={currency}
            variant="bodyLargeEmphasized"
            tone={average.left < 0 ? "danger" : "primary"}
          />
        </FigureRow>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  chart: { gap: space[4] },
  figures: { gap: space[2] },
  section: { gap: space[4] },
  heading: { marginBottom: -space[1] },
});
