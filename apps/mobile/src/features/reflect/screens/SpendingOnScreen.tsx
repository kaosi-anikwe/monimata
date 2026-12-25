import { Stack, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";

import { longMonthLabel, type Month } from "@/features/plan/month";
import { usePlanAccounts } from "@/features/transactions/api/transactions";
import { TransactionList } from "@/features/transactions/components/TransactionList";
import { usePlanCurrency } from "@/lib/plan/currentPlan";
import { useOnline } from "@/lib/query/online";
import {
  OfflineNote,
  SegmentedPill,
  layout,
  space,
  stackHeader,
  useTheme,
} from "@/ui";

import { useSpending, useSpendingTransactions } from "../api/reports";
import { ReportState } from "../components/ReportState";
import { SpendingChart } from "../components/SpendingChart";
import { RANGES, shownOf, type Range } from "../periods";
import { subjectOf, type SubjectParams } from "../subject";

/**
 * One category's spending, or one merchant's: a bar for each month, and the
 * transactions behind the ones on show. It opens where the report was.
 */
export function SpendingOnScreen() {
  const { colors } = useTheme();
  const online = useOnline();
  const currency = usePlanCurrency();
  const accounts = usePlanAccounts();
  const { name, scope, ...from } = subjectOf(
    useLocalSearchParams<SubjectParams>(),
  );
  const [range, setRange] = useState<Range>(from.range);
  const [chosen, setChosen] = useState<Month | null>(from.month);
  const query = useSpending(range, scope, "category");
  const report = query.data;
  const shown = report ? shownOf(report, chosen) : null;
  const list = useSpendingTransactions(
    scope,
    shown && { first: shown.first, last: shown.last },
  );
  const accountNames = useMemo(
    () => new Map((accounts.data ?? []).map((a) => [a.id, a.name])),
    [accounts.data],
  );
  const header = <Stack.Screen options={stackHeader(colors, name)} />;
  const screen = [styles.screen, { backgroundColor: colors.background.screen }];

  if (!report || !shown) {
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
          title: "Nothing spent here",
          body: shown.period.month
            ? `There was nothing in ${longMonthLabel(shown.period.month)}.`
            : "Try looking further back.",
        }}
        header={
          <View style={styles.header}>
            <SegmentedPill
              options={RANGES}
              value={range}
              onChange={setRange}
              accessibilityLabel="How far back"
            />
            {!online ? (
              <OfflineNote>
                Offline. These are your last saved figures.
              </OfflineNote>
            ) : null}
            <SpendingChart
              report={report}
              shown={shown}
              currency={currency}
              chosen={chosen}
              onChoose={setChosen}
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
