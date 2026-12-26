// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { ReflectOverview } from "@monimata/shared-types";
import { StyleSheet, View } from "react-native";

import { useMoneyText } from "@/lib/money/useMoneyText";
import { Amount, ListRow, Text, space } from "@/ui";

import { dayAndMonth, monthTitle } from "../periods";
import { ReportCard } from "./ReportCard";

type Props = {
  overview: ReflectOverview;
  currency: string;
  onPress: () => void;
};

/**
 * Income and spending in brief: what came in this month, what was spent and
 * what's left of it, the first two against the same days of last month.
 */
export function ThisMonth({ overview, currency, onPress }: Props) {
  const { spoken } = useMoneyText(currency);
  const { this_month: now, last_month: before } = overview;
  const title = monthTitle(now.until.slice(0, 7));
  const figure = (amount: number) => (
    <Amount amount={amount} currency={currency} variant="bodyLargeEmphasized" />
  );
  return (
    <ReportCard
      title="Income and spending"
      accessibilityLabel={`Income and spending. ${title}: income ${spoken(now.income)}, spending ${spoken(now.spent)}, left over ${spoken(now.left)}`}
      onPress={onPress}
      testID="this-month"
    >
      <View style={styles.month}>
        <Text variant="bodyMedium" tone="secondary">
          {title}
        </Text>
        <ListRow
          title="Income"
          subtitle={
            before ? (
              <Against
                amount={now.income}
                before={before.income}
                until={before.until}
                currency={currency}
              />
            ) : undefined
          }
          trailing={figure(now.income)}
          testID="this-month-income"
        />
        <ListRow
          title="Spending"
          subtitle={
            before ? (
              <Against
                amount={now.spent}
                before={before.spent}
                until={before.until}
                currency={currency}
              />
            ) : undefined
          }
          trailing={figure(now.spent)}
          testID="this-month-spending"
        />
        <ListRow
          title="Left over"
          trailing={figure(now.left)}
          testID="this-month-left"
        />
      </View>
    </ReportCard>
  );
}

/** "₦12,000.00 less than by 26 Nov". */
function Against({
  amount,
  before,
  until,
  currency,
}: {
  amount: number;
  before: number;
  until: string;
  currency: string;
}) {
  const change = amount - before;
  const day = dayAndMonth(until);
  return (
    <Text variant="bodyMedium" tone="secondary">
      {change === 0 ? (
        `The same as by ${day}`
      ) : (
        <>
          <Amount
            amount={Math.abs(change)}
            currency={currency}
            variant="bodyMedium"
            tone="secondary"
          />
          {` ${change > 0 ? "more" : "less"} than by ${day}`}
        </>
      )}
    </Text>
  );
}

const styles = StyleSheet.create({ month: { gap: space[1] } });
