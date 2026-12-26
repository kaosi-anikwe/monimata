// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { currentMonth, type Month } from "@/features/plan/month";
import { BarChart, EmptyState, Text, space } from "@/ui";

import { useAgeOfMoney } from "../api/reports";
import { Headline } from "../components/Headline";
import { ReportLayout } from "../components/ReportLayout";
import { Understanding } from "../components/Understanding";
import { ageChange, days, paymentsLeft } from "../age";
import { columnOf, momentTitle, monthBefore, type Range } from "../periods";

/**
 * Age of money: how many days money sat before it was spent, at the end of
 * each month. Months don't add up here, so letting a bar go comes back to now.
 */
export function AgeOfMoneyScreen() {
  const [range, setRange] = useState<Range>("6");
  const [chosen, setChosen] = useState<Month>(() => currentMonth());
  const query = useAgeOfMoney(range);
  const report = query.data;
  const months = report?.months ?? [];
  const shown = months.find((m) => m.month === chosen) ?? months.at(-1);

  return (
    <ReportLayout
      title="Age of money"
      query={query}
      range={range}
      onRange={setRange}
      hasAmounts={false}
      testID="age-of-money"
    >
      {report && shown ? (
        <>
          {report.first_month ? (
            <View style={styles.chart}>
              <Headline
                title={momentTitle(shown.month)}
                change={
                  shown.change === null
                    ? null
                    : shown.change === 0
                      ? `The same as at the end of ${monthBefore(shown.month)}`
                      : `${ageChange(shown.change)} since the end of ${monthBefore(shown.month)}`
                }
              >
                <Text variant="headlineSmall" testID="report-figure">
                  {shown.days === null ? "Not known" : days(shown.days)}
                </Text>
              </Headline>
              <BarChart
                columns={months.map((m) => ({
                  ...columnOf(m.month),
                  values: m.days === null ? [] : [m.days],
                  accessibilityLabel: `${momentTitle(m.month)}, ${
                    m.days === null ? "not known" : days(m.days)
                  }`,
                }))}
                selected={shown.month}
                onSelect={(month) => setChosen(month ?? currentMonth())}
                marksZero
                // Days are whole.
                formatTick={(value) =>
                  Number.isInteger(value) ? String(value) : ""
                }
                testID="report-chart"
              />
            </View>
          ) : (
            <EmptyState
              title="Not enough payments yet"
              body={`Your age of money shows here ${paymentsLeft(report.payments_left)}.`}
              framed={false}
              style={styles.state}
            />
          )}
          <Understanding
            title="Understanding age of money"
            paragraphs={[
              "This is how long your money sits with you before you spend it. When you pay for something, MoniMata counts your oldest money as spent first.",
              "Money that came in on the 1st and was spent on the 20th was 19 days old. The figure is the average of your last 10 payments.",
              "At 0 days, you're spending money before it comes in, such as from an overdraft.",
              "Higher is better. At 30 days or more, you're living on last month's money, not waiting for the next to come in.",
            ]}
          />
        </>
      ) : null}
    </ReportLayout>
  );
}

const styles = StyleSheet.create({
  chart: { gap: space[4] },
  state: { marginTop: space[10] },
});
