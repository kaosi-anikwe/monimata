// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { StyleSheet, View } from "react-native";

import { longMonthLabel, type Month } from "@/features/plan/month";
import { shortMoney } from "@/lib/money/format";
import { useMoneyText } from "@/lib/money/useMoneyText";
import { Amount, AverageKey, BarChart, space } from "@/ui";

import { columnOf } from "../periods";
import { FigureRow } from "./FigureRow";
import { Headline } from "./Headline";

type Props = {
  months: readonly { month: string | null; amount: number }[];
  /** The chosen month's figure, or all of them together, and its name. */
  title: string;
  amount: number;
  average: number | null;
  currency: string;
  chosen: Month | null;
  onChoose: (month: Month | null) => void;
};

/**
 * An amount for each month, such as what was spent, under the one on show. A
 * dashed line marks what a month comes to.
 */
export function AmountChart({
  months,
  title,
  amount,
  average,
  currency,
  chosen,
  onChoose,
}: Props) {
  const { hidden, spoken } = useMoneyText(currency);
  // One new this month comes to nothing yet, which says nothing.
  const typical = average || null;
  return (
    <View style={styles.chart}>
      <Headline title={title}>
        <Amount
          amount={amount}
          currency={currency}
          variant="headlineSmall"
          testID="report-figure"
        />
      </Headline>
      <BarChart
        columns={months.flatMap((m) =>
          m.month
            ? [
                {
                  ...columnOf(m.month),
                  values: [m.amount],
                  accessibilityLabel: `${longMonthLabel(m.month)}, ${spoken(m.amount)}`,
                },
              ]
            : [],
        )}
        selected={chosen}
        onSelect={onChoose}
        average={typical}
        formatTick={(value) => (hidden ? "" : shortMoney(value))}
        testID="report-chart"
      />
      {typical !== null ? (
        <FigureRow
          mark={<AverageKey />}
          label="Monthly average"
          testID="report-average"
        >
          <Amount amount={typical} currency={currency} />
        </FigureRow>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ chart: { gap: space[4] } });
