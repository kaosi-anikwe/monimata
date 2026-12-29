// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useRouter } from "expo-router";
import { useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";

import { DevLinks } from "@/features/dev-gallery/DevLinks";
import { SortHistoryPrompt } from "@/features/review";
import { AddTransactionButton } from "@/features/transactions/components/AddTransactionButton";
import { usePlanCurrency } from "@/lib/plan/currentPlan";
import { useOnline } from "@/lib/query/online";
import {
  EmptyState,
  FAB_CLEARANCE,
  HideAmounts,
  OfflineNote,
  StatusBarFade,
  Text,
  layout,
  space,
  useTheme,
} from "@/ui";

import { useOverview } from "../api/reports";
import {
  AgeOfMoneyBrief,
  NetWorthBrief,
  RepeatsBrief,
} from "../components/BriefCards";
import { FurtherBack } from "../components/FurtherBack";
import { ReportState } from "../components/ReportState";
import { SpendingCard } from "../components/SpendingCard";
import { ThisMonth } from "../components/ThisMonth";

/** The Reflect tab: this month so far, and a card for each report. */
export function ReflectScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const online = useOnline();
  const currency = usePlanCurrency();
  const overview = useOverview();
  const [refreshing, setRefreshing] = useState(false);

  return (
    <View style={styles.screen}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.text.secondary}
            colors={[colors.accent.brand]}
            onRefresh={async () => {
              setRefreshing(true);
              await overview.refetch();
              setRefreshing(false);
            }}
          />
        }
        testID="reflect"
      >
        <View style={styles.title}>
          <Text variant="headlineMediumEmphasized" accessibilityRole="header">
            Reflect
          </Text>
          <HideAmounts />
        </View>
        {!online && overview.data ? (
          <OfflineNote>Offline. These are your last saved figures.</OfflineNote>
        ) : null}
        {overview.data ? (
          overview.data.first_month === null ? (
            <>
              <EmptyState
                title="Nothing here yet"
                body="Once you have transactions, this shows what came in and where it went."
                framed={false}
                style={styles.state}
              />
              <FurtherBack first={null} />
            </>
          ) : (
            <View style={styles.reports}>
              <SortHistoryPrompt />
              <ThisMonth
                overview={overview.data}
                currency={currency}
                onPress={() => router.push("/income-and-spending")}
              />
              <FurtherBack first={overview.data.first_month} />
              <SpendingCard
                spending={overview.data.spending}
                onPress={() => router.push("/spending")}
              />
              {overview.data.net_worth ? (
                <NetWorthBrief
                  month={overview.data.net_worth}
                  currency={currency}
                  onPress={() => router.push("/net-worth")}
                />
              ) : null}
              <AgeOfMoneyBrief
                month={overview.data.age_of_money}
                left={overview.data.payments_left}
                onPress={() => router.push("/age-of-money")}
              />
              <RepeatsBrief
                report={overview.data.repeats}
                currency={currency}
                onPress={() => router.push("/repeats")}
              />
            </View>
          )
        ) : (
          <ReportState query={overview} />
        )}
        <DevLinks />
      </ScrollView>
      <StatusBarFade />
      <AddTransactionButton />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    padding: layout.screenPadding,
    paddingTop: space[12],
    paddingBottom: FAB_CLEARANCE,
    gap: layout.sectionGap,
  },
  title: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  reports: { gap: space[4] },
  state: { marginTop: space[10] },
});
