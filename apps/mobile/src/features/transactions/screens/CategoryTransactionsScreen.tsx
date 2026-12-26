// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Stack, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";

import { useCategoryNames } from "@/features/plan";
import { daysOf, longMonthLabel } from "@/features/plan/month";
import {
  SearchField,
  Text,
  headerActions,
  space,
  stackHeader,
  useHideAmountsAction,
  useTheme,
} from "@/ui";

import { usePlanAccounts, useTransactions } from "../api/transactions";
import {
  useAddTransactionAction,
  TransactionSnackbar,
} from "../components/AddTransactionButton";
import { TransactionList } from "../components/TransactionList";

/** One category's transactions in a month, from its detail. */
export function CategoryTransactionsScreen() {
  const { colors } = useTheme();
  const { id = "", month } = useLocalSearchParams<{
    id: string;
    month?: string;
  }>();
  const eye = useHideAmountsAction();
  const add = useAddTransactionAction({ categoryId: id });
  const names = useCategoryNames();
  const accounts = usePlanAccounts();
  const [search, setSearch] = useState("");
  const list = useTransactions({
    categoryId: id,
    search,
    ...(month ? daysOf(month) : {}),
  });
  const accountNames = useMemo(
    () => new Map((accounts.data ?? []).map((a) => [a.id, a.name])),
    [accounts.data],
  );

  return (
    <View
      style={[styles.screen, { backgroundColor: colors.background.screen }]}
    >
      <Stack.Screen
        options={{
          ...stackHeader(colors, names.get(id) ?? "Transactions"),
          ...headerActions(colors, [eye, add]),
        }}
      />
      <TransactionList
        list={list}
        accountNames={accountNames}
        empty={
          search.trim()
            ? { title: "Nothing matches", body: "Try other words." }
            : {
                title: "No transactions yet",
                body: "What you spend from this category shows up here.",
              }
        }
        header={
          <View style={styles.header}>
            <SearchField
              value={search}
              onChangeText={setSearch}
              placeholder="Search transactions"
              autoCorrect={false}
              testID="transactions-search"
            />
            {month ? (
              <Text variant="bodyMedium" tone="secondary">
                {longMonthLabel(month)}
              </Text>
            ) : null}
          </View>
        }
      />
      <TransactionSnackbar />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { gap: space[3] },
});
