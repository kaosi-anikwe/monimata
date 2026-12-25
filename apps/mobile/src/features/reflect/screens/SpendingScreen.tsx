import type { SpendingBy } from "@monimata/shared-types";
import { Stack, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";

import { useCategoryLabels } from "@/features/plan";
import { currentMonth, type Month } from "@/features/plan/month";
import { usePlanAccounts } from "@/features/transactions/api/transactions";
import { usePlanCurrency } from "@/lib/plan/currentPlan";
import { useOnline } from "@/lib/query/online";
import {
  Button,
  ChipGroup,
  OfflineNote,
  SegmentedPill,
  Text,
  headerActions,
  layout,
  space,
  stackHeader,
  useTheme,
} from "@/ui";

import { useSpending } from "../api/reports";
import { ReportFilterSheet } from "../components/ReportFilterSheet";
import { ReportState } from "../components/ReportState";
import { SpendingChart } from "../components/SpendingChart";
import { SpendingRows, type Picked } from "../components/SpendingRows";
import { Understanding } from "../components/Understanding";
import { RANGES, shownOf, type Range } from "../periods";
import { EVERYTHING, describeScope, isNarrowed, type Scope } from "../scope";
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
 * that leads here shows it. The filter lasts until the user leaves.
 */
export function SpendingScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const online = useOnline();
  const currency = usePlanCurrency();
  const categories = useCategoryLabels();
  const accounts = usePlanAccounts();
  const [range, setRange] = useState<Range>("6");
  const [by, setBy] = useState<SpendingBy>("category");
  const [scope, setScope] = useState<Scope>(EVERYTHING);
  const [chosen, setChosen] = useState<Month | null>(() => currentMonth());
  const [filtering, setFiltering] = useState(0);
  const [filterUp, setFilterUp] = useState(false);
  const query = useSpending(range, scope, by);
  const report = query.data;
  const shown = report ? shownOf(report, chosen) : null;
  const narrowed = isNarrowed(scope);
  const accountNames = useMemo(
    () => new Map((accounts.data ?? []).map((a) => [a.id, a.name])),
    [accounts.data],
  );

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
    <View
      style={[styles.screen, { backgroundColor: colors.background.screen }]}
    >
      <Stack.Screen
        options={{
          ...stackHeader(colors, "Spending"),
          ...headerActions(colors, [
            {
              icon: "filter",
              accessibilityLabel: narrowed ? "Filter, on" : "Filter",
              onPress: () => {
                setFiltering(filtering + 1);
                setFilterUp(true);
              },
              testID: "spending-filter",
            },
          ]),
        }}
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        testID="spending"
      >
        <SegmentedPill
          options={RANGES}
          value={range}
          onChange={setRange}
          accessibilityLabel="How far back"
        />
        {!online && report ? (
          <OfflineNote>Offline. These are your last saved figures.</OfflineNote>
        ) : null}
        {narrowed ? (
          <View style={styles.filter}>
            <Text style={styles.scope} testID="spending-scope">
              {describeScope(scope, categories, accountNames)}
            </Text>
            <Button
              label="Clear"
              size="xs"
              variant="secondary"
              onPress={() => setScope(EVERYTHING)}
              testID="spending-clear"
            />
          </View>
        ) : null}
        {report && shown ? (
          <>
            <SpendingChart
              report={report}
              shown={shown}
              currency={currency}
              chosen={chosen}
              onChoose={setChosen}
            />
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
                <SpendingRows
                  period={shown.period}
                  by={by}
                  currency={currency}
                  onPick={open}
                />
              ) : (
                <Text tone="secondary" style={styles.nothing}>
                  {narrowed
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
        ) : (
          <ReportState query={query} />
        )}
      </ScrollView>
      <ReportFilterSheet
        key={filtering}
        isPresented={filterUp}
        onDismiss={() => setFilterUp(false)}
        scope={scope}
        onApply={setScope}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    padding: layout.screenPadding,
    paddingTop: space[2],
    paddingBottom: space[12],
    gap: layout.sectionGap,
  },
  filter: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
  },
  scope: { flex: 1 },
  list: { gap: space[4] },
  loading: { marginVertical: space[10] },
  nothing: { textAlign: "center", marginVertical: space[6] },
});
