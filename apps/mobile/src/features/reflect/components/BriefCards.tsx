// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/** The reports that come to one figure, in brief on the Reflect tab. */
import type {
  AgeOfMoneyMonth,
  NetWorthMonth,
  RepeatsReport,
} from "@monimata/shared-types";

import { useMoneyText } from "@/lib/money/useMoneyText";
import { Amount, ListRow, Text } from "@/ui";

import { ageChange, days, paymentsLeft } from "../age";
import { dayAndMonth, monthBefore } from "../periods";
import { ReportCard } from "./ReportCard";

/** What the accounts hold together, and what that is against last month. */
export function NetWorthBrief({
  month,
  currency,
  onPress,
}: {
  month: NetWorthMonth;
  currency: string;
  onPress: () => void;
}) {
  const { shown, spoken, hidden } = useMoneyText(currency);
  const total = month.total ?? 0;
  const { change } = month;
  const word = change !== null && change < 0 ? "Down" : "Up";
  const since = `since ${monthBefore(month.month)}`;
  // Dots would say nothing here.
  const compared = change !== null && change !== 0 && !hidden;
  return (
    <ReportCard
      title="Net worth"
      accessibilityLabel={`Net worth. ${spoken(total)}${
        compared ? `. ${word} ${spoken(Math.abs(change))} ${since}` : ""
      }`}
      onPress={onPress}
      testID="net-worth-card"
    >
      <ListRow
        title="Now"
        subtitle={
          compared ? `${word} ${shown(Math.abs(change))} ${since}` : undefined
        }
        trailing={
          <Amount
            amount={total}
            currency={currency}
            variant="bodyLargeEmphasized"
            tone={total < 0 ? "danger" : "primary"}
          />
        }
      />
    </ReportCard>
  );
}

/** How long money sits before it's spent, or when there'll be an answer. */
export function AgeOfMoneyBrief({
  month,
  left,
  onPress,
}: {
  month: AgeOfMoneyMonth;
  /** Payments still to come before there's an age. */
  left: number;
  onPress: () => void;
}) {
  const compared = month.change
    ? `${ageChange(month.change)} since ${monthBefore(month.month)}`
    : undefined;
  const said =
    month.days === null
      ? `Shows ${paymentsLeft(left)}`
      : [days(month.days), compared].filter(Boolean).join(". ");
  return (
    <ReportCard
      title="Age of money"
      accessibilityLabel={`Age of money. ${said}`}
      onPress={onPress}
      testID="age-card"
    >
      {month.days === null ? (
        <Text variant="bodyMedium" tone="secondary">
          {said}
        </Text>
      ) : (
        <ListRow
          title="Now"
          subtitle={compared}
          trailing={
            <Text variant="bodyLargeEmphasized">{days(month.days)}</Text>
          }
        />
      )}
    </ReportCard>
  );
}

/** What repeating transactions take in a month, and the next one. */
export function RepeatsBrief({
  report,
  currency,
  onPress,
}: {
  report: RepeatsReport;
  currency: string;
  onPress: () => void;
}) {
  const { spoken } = useMoneyText(currency);
  const next = report.repeats[0];
  if (!next) return null;
  const said = `Next is ${next.name} on ${dayAndMonth(next.next_due)}`;
  return (
    <ReportCard
      title="Repeats"
      accessibilityLabel={`Repeats. ${spoken(report.out_a_month)} goes out each month. ${said}`}
      onPress={onPress}
      testID="repeats-card"
    >
      <ListRow
        title="Goes out each month"
        subtitle={said}
        trailing={
          <Amount
            amount={report.out_a_month}
            currency={currency}
            variant="bodyLargeEmphasized"
          />
        }
      />
    </ReportCard>
  );
}
