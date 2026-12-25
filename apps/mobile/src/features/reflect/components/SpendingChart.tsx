import type { SpendingReport } from "@monimata/shared-types";
import { StyleSheet, View } from "react-native";

import {
  longMonthLabel,
  parseMonth,
  shortMonthName,
  type Month,
} from "@/features/plan/month";
import { shortMoney } from "@/lib/money/format";
import { useMoneyText } from "@/lib/money/useMoneyText";
import { Amount, AverageKey, BarChart, Text, space } from "@/ui";

import type { Shown } from "../periods";

type Props = {
  report: SpendingReport;
  shown: Shown;
  currency: string;
  chosen: Month | null;
  onChoose: (month: Month | null) => void;
};

/**
 * What was spent in the months on show, over a bar for each: the figure is
 * the chosen month's, or all of them together, and a dashed line marks what
 * a month comes to.
 */
export function SpendingChart({
  report,
  shown,
  currency,
  chosen,
  onChoose,
}: Props) {
  const { hidden, spoken } = useMoneyText(currency);
  const columns = report.months.flatMap(({ month, spent }) => {
    if (!month) return [];
    const { year, index } = parseMonth(month);
    return [
      {
        key: month,
        label: shortMonthName(index),
        sublabel: index === 0 ? String(year) : undefined,
        value: spent,
        accessibilityLabel: `${longMonthLabel(month)}, ${spoken(spent)}`,
      },
    ];
  });
  return (
    <View style={styles.chart}>
      <View style={styles.figure} accessible accessibilityLiveRegion="polite">
        <Text variant="bodyMedium" tone="secondary" testID="report-period">
          {shown.title}
        </Text>
        <Amount
          amount={shown.period.spent}
          currency={currency}
          variant="headlineSmall"
          testID="report-figure"
        />
      </View>
      <BarChart
        columns={columns}
        selected={chosen}
        onSelect={onChoose}
        average={report.average}
        formatTick={(value) => (hidden ? "" : shortMoney(value))}
        testID="spending-chart"
      />
      {report.average !== null ? (
        <View style={styles.average} accessible testID="report-average">
          <AverageKey />
          <Text variant="bodyLarge" style={styles.label}>
            Monthly average
          </Text>
          <Amount amount={report.average} currency={currency} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  chart: { gap: space[4] },
  figure: { gap: space[1] },
  average: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: space[3],
  },
  label: { flexGrow: 1 },
});
