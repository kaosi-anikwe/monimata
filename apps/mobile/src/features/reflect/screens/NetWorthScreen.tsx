// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { NetWorthMonth } from "@monimata/shared-types";
import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { useAccounts } from "@/features/accounts/api/accounts";
import { BankLogo } from "@/features/accounts/components/BankLogo";
import {
  currentMonth,
  longMonthLabel,
  type Month,
} from "@/features/plan/month";
import { shortMoney } from "@/lib/money/format";
import { useMoneyText } from "@/lib/money/useMoneyText";
import { usePlanCurrency } from "@/lib/plan/currentPlan";
import {
  Amount,
  BarChart,
  ChartKey,
  EmptyState,
  ListGroup,
  ListRow,
  Text,
  space,
} from "@/ui";

import { useNetWorth } from "../api/reports";
import { FigureRow } from "../components/FigureRow";
import { Headline } from "../components/Headline";
import { ReportLayout } from "../components/ReportLayout";
import { Understanding } from "../components/Understanding";
import { columnOf, momentTitle, monthBefore, type Range } from "../periods";

/**
 * Net worth (Figma 183:46610): a bar for what the accounts held at the end of
 * each month, and each account's part of the chosen one. Once an account is
 * overdrawn, that hangs below in red and a line follows the net. Months don't
 * add up here, so letting a bar go comes back to now.
 */
export function NetWorthScreen() {
  const router = useRouter();
  const currency = usePlanCurrency();
  const { hidden, spoken } = useMoneyText(currency);
  const accounts = useAccounts().data ?? [];
  const [range, setRange] = useState<Range>("6");
  const [chosen, setChosen] = useState<Month>(() => currentMonth());
  const query = useNetWorth(range);
  const months = query.data?.months ?? [];
  const shown = months.find((m) => m.month === chosen) ?? months.at(-1);
  const owes = months.some((m) => m.overdrawn < 0);

  // A closed account shows where it still held something.
  const balances = new Map(
    shown?.accounts.map((a) => [a.account_id, a.balance]) ?? [],
  );
  const listed = accounts.filter(
    (a) => !a.exclude_from_net_worth && (!a.closed_at || !!balances.get(a.id)),
  );

  return (
    <ReportLayout
      title="Net worth"
      query={query}
      range={range}
      onRange={setRange}
      testID="net-worth-report"
    >
      {query.data?.first_month && shown ? (
        <>
          <View style={styles.chart}>
            <Headline
              title={momentTitle(shown.month)}
              // Dots would say nothing here.
              change={
                shown.change === null || hidden ? null : (
                  <Change month={shown} currency={currency} />
                )
              }
            >
              {shown.total === null ? (
                <Text variant="headlineSmall" testID="report-figure">
                  Not known
                </Text>
              ) : (
                <Amount
                  amount={shown.total}
                  currency={currency}
                  variant="headlineSmall"
                  tone={shown.total < 0 ? "danger" : "primary"}
                  testID="report-figure"
                />
              )}
            </Headline>
            <BarChart
              columns={months.map((m) => ({
                ...columnOf(m.month),
                values: [m.have, m.overdrawn],
                line: owes ? m.total : null,
                accessibilityLabel: `${momentTitle(m.month)}, ${
                  m.total === null ? "not known" : spoken(m.total)
                }`,
              }))}
              series={["lime", "danger"]}
              stacked
              selected={shown.month}
              onSelect={(month) => setChosen(month ?? currentMonth())}
              formatTick={(value) => (hidden ? "" : shortMoney(value))}
              testID="report-chart"
            />
            {owes ? <Owed month={shown} currency={currency} /> : null}
          </View>
          <ListGroup>
            {listed.map((account) => {
              const balance = balances.get(account.id);
              return (
                <ListRow
                  key={account.id}
                  leading={
                    <BankLogo
                      logoUrl={account.logo_url}
                      institution={account.institution}
                      cash={account.account_type === "cash"}
                    />
                  }
                  title={account.name}
                  accessibilityLabel={`${account.name}, ${
                    balance === undefined ? "not known" : spoken(balance)
                  }`}
                  trailing={
                    balance === undefined ? (
                      <Text tone="secondary">Not known</Text>
                    ) : (
                      <Amount
                        amount={balance}
                        currency={currency}
                        tone={balance < 0 ? "danger" : "primary"}
                      />
                    )
                  }
                  onPress={() =>
                    router.push({
                      pathname: "/account/[id]",
                      params: { id: account.id },
                    })
                  }
                  testID={`net-worth-${account.id}`}
                />
              );
            })}
          </ListGroup>
          <Understanding
            title="Understanding net worth"
            paragraphs={[
              `Your net worth is what your accounts hold together. Each bar is the end of a month, and the last one is now.${
                owes
                  ? " Red is what you owe on overdrawn accounts, and the line is what's left with that taken off."
                  : ""
              }`,
              "Before an account was in MoniMata, this uses the balances printed on its statements. Upload older ones to see further back.",
              `MoniMata knows your balances from ${longMonthLabel(query.data.first_month)} on. An account that's "Not known" joined later, and what it already held then isn't counted as money gained.`,
            ]}
          />
        </>
      ) : query.data ? (
        <EmptyState
          title="Nothing to add up yet"
          body="Your net worth shows here once an account counts in it."
          framed={false}
          style={styles.state}
        />
      ) : null}
    </ReportLayout>
  );
}

/** "Up ₦5,000.00 since the end of Nov". */
function Change({
  month: { month, change },
  currency,
}: {
  month: NetWorthMonth;
  currency: string;
}) {
  const end = `the end of ${monthBefore(month)}`;
  if (!change) return `The same as at ${end}`;
  return (
    <>
      {change > 0 ? "Up " : "Down "}
      <Amount
        amount={Math.abs(change)}
        currency={currency}
        variant="bodyLargeEmphasized"
      />
      {` since ${end}`}
    </>
  );
}

/** What there is and what's owed, for the chart's two bars and its line. */
function Owed({ month, currency }: { month: NetWorthMonth; currency: string }) {
  return (
    <View style={styles.figures}>
      <FigureRow mark={<ChartKey mark="lime" />} label="You have">
        <Amount amount={month.have} currency={currency} />
      </FigureRow>
      <FigureRow mark={<ChartKey mark="danger" />} label="Overdrawn">
        <Amount amount={month.overdrawn} currency={currency} />
      </FigureRow>
      <FigureRow mark={<ChartKey mark="line" />} label="Net worth">
        {month.total === null ? (
          "Not known"
        ) : (
          <Amount amount={month.total} currency={currency} />
        )}
      </FigureRow>
    </View>
  );
}

const styles = StyleSheet.create({
  chart: { gap: space[4] },
  figures: { gap: space[2] },
  state: { marginTop: space[10] },
});
