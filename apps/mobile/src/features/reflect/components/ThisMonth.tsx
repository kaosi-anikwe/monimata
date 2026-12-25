import type { ReflectOverview } from "@monimata/shared-types";
import { StyleSheet } from "react-native";

import { Amount, Card, ListRow, Text, space } from "@/ui";

import { dayAndMonth, monthTitle } from "../periods";

type Props = {
  overview: ReflectOverview;
  currency: string;
};

/**
 * The month so far: what came in, what was spent and what's left of it, the
 * first two against the same days of last month.
 */
export function ThisMonth({ overview, currency }: Props) {
  const { this_month: now, last_month: before } = overview;
  const figure = (amount: number) => (
    <Amount amount={amount} currency={currency} variant="bodyLargeEmphasized" />
  );
  return (
    <Card style={styles.card} testID="this-month">
      <Text
        variant="titleMedium"
        accessibilityRole="header"
        style={styles.title}
      >
        {monthTitle(now.until.slice(0, 7))}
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
    </Card>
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

const styles = StyleSheet.create({
  card: { gap: space[1] },
  title: { marginBottom: space[1] },
});
