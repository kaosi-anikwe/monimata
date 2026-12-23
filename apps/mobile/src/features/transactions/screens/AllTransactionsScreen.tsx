import type { Transaction } from "@monimata/shared-types";
import { Stack, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  View,
} from "react-native";

import { useCategoryLabels } from "@/features/plan";
import { daysOf, longMonthLabel } from "@/features/plan/month";
import { errorMessage } from "@/lib/api/errors";
import { usePlanCurrency } from "@/lib/plan/currentPlan";
import { groupByDate } from "@/lib/time/day";
import {
  ChipGroup,
  ChoiceMenu,
  EmptyState,
  LIST_GAP,
  ListSubheader,
  SearchField,
  Text,
  layout,
  positionOf,
  space,
  stackHeader,
  useTheme,
  type ListPosition,
} from "@/ui";

import {
  usePlanAccounts,
  useTransactions,
  type Show,
} from "../api/transactions";
import {
  AddTransactionAction,
  TransactionSnackbar,
} from "../components/AddTransactionButton";
import { TransactionRow } from "../components/TransactionRow";
import { WaitingList } from "../components/WaitingList";

const SHOWS = [
  { value: "all", label: "All", testID: "show-all" },
  { value: "review", label: "To review", testID: "show-review" },
  { value: "in", label: "In", testID: "show-in" },
  { value: "out", label: "Out", testID: "show-out" },
] as const satisfies readonly { value: Show; label: string; testID: string }[];

const EVERY = "every";

type Item =
  | { key: string; day: string }
  | { key: string; tx: Transaction; position: ListPosition };

/**
 * Every transaction in the Plan, or one category's in a month (from category
 * detail): searched, filtered and by account, newest first under their days.
 */
export function AllTransactionsScreen() {
  const { colors } = useTheme();
  const { category, month } = useLocalSearchParams<{
    category?: string;
    month?: string;
  }>();
  const currency = usePlanCurrency();
  const categories = useCategoryLabels();
  const accounts = usePlanAccounts();
  const [show, setShow] = useState<Show>("all");
  const [accountId, setAccountId] = useState(EVERY);
  const [search, setSearch] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const list = useTransactions({
    show,
    accountId: accountId === EVERY ? null : accountId,
    categoryId: category,
    search,
    ...(month ? daysOf(month) : {}),
  });

  const accountNames = useMemo(
    () => new Map((accounts.data ?? []).map((a) => [a.id, a.name])),
    [accounts.data],
  );
  const items = useMemo(
    () =>
      groupByDate(
        list.data?.pages.flatMap((p) => p.items) ?? [],
        (t) => t.date,
      ).flatMap((day): Item[] => [
        { key: `day-${day.items[0]?.id}`, day: day.label },
        ...day.items.map((tx, i) => ({
          key: tx.id,
          tx,
          position: positionOf(i, day.items.length),
        })),
      ]),
    [list.data],
  );

  // What's waiting can't be searched, and belongs to no month yet.
  const waiting =
    category || show !== "all" || search.trim() ? undefined : (
      <WaitingList accountId={accountId === EVERY ? undefined : accountId} />
    );

  const narrowed = show !== "all" || accountId !== EVERY || !!search.trim();
  return (
    <View
      style={[styles.screen, { backgroundColor: colors.background.screen }]}
    >
      <Stack.Screen
        options={{
          ...stackHeader(
            colors,
            category
              ? (categories.get(category)?.name ?? "Transactions")
              : "All transactions",
          ),
          headerRight: () => <AddTransactionAction categoryId={category} />,
        }}
      />
      <View style={styles.top}>
        <SearchField
          value={search}
          onChangeText={setSearch}
          placeholder="Search transactions"
          autoCorrect={false}
          testID="transactions-search"
        />
        {category ? (
          month ? (
            <Text variant="bodyMedium" tone="secondary">
              {longMonthLabel(month)}
            </Text>
          ) : null
        ) : (
          <ChipGroup
            options={SHOWS}
            value={show}
            onChange={setShow}
            accessibilityLabel="Show"
          />
        )}
        {(accounts.data?.length ?? 0) > 1 ? (
          <View style={styles.account}>
            <ChoiceMenu
              value={accountId}
              options={[
                { value: EVERY, label: "All accounts" },
                ...(accounts.data ?? []).map((a) => ({
                  value: a.id,
                  label: a.name,
                })),
              ]}
              onChange={setAccountId}
              accessibilityLabel="Account"
              testID="transactions-account"
            />
          </View>
        ) : null}
      </View>
      {list.data ? (
        <FlatList
          data={items}
          keyExtractor={(item) => item.key}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.list}
          ListHeaderComponent={waiting}
          renderItem={({ item }) =>
            "day" in item ? (
              <ListSubheader>{item.day}</ListSubheader>
            ) : (
              <TransactionRow
                tx={item.tx}
                position={item.position}
                currency={currency}
                categories={categories}
                account={
                  accountId === EVERY
                    ? accountNames.get(item.tx.account_id)
                    : undefined
                }
              />
            )
          }
          onEndReached={() => {
            if (list.hasNextPage && !list.isFetchingNextPage) {
              void list.fetchNextPage();
            }
          }}
          onEndReachedThreshold={0.5}
          ListEmptyComponent={
            <EmptyState
              title={
                narrowed
                  ? show === "review" && !search.trim()
                    ? "Nothing to review"
                    : "Nothing matches"
                  : "No transactions yet"
              }
              body={
                narrowed
                  ? show === "review" && !search.trim()
                    ? "Everything you've spent has a category."
                    : "Try other words, or show all."
                  : "Add one with the + above, or forward your bank alerts."
              }
              framed={false}
              style={styles.empty}
            />
          }
          ListFooterComponent={
            list.isFetchingNextPage ? (
              <ActivityIndicator
                accessibilityLabel="Loading more"
                color={colors.text.secondary}
              />
            ) : undefined
          }
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              tintColor={colors.text.secondary}
              colors={[colors.accent.brand]}
              onRefresh={async () => {
                setRefreshing(true);
                await list.refetch();
                setRefreshing(false);
              }}
            />
          }
          testID="transactions-list"
        />
      ) : list.isError || list.fetchStatus === "paused" ? (
        <View style={styles.list}>
          {waiting}
          <EmptyState
            title="Transactions didn't load"
            body={
              list.isError
                ? errorMessage(list.error)
                : "They'll load once you're back online."
            }
            action={
              list.isError
                ? { label: "Try again", onPress: () => void list.refetch() }
                : undefined
            }
            framed={false}
            style={styles.empty}
          />
        </View>
      ) : (
        <ActivityIndicator
          accessibilityLabel="Loading transactions"
          color={colors.text.secondary}
          style={styles.empty}
        />
      )}
      <TransactionSnackbar />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  top: {
    paddingHorizontal: layout.screenPadding,
    paddingTop: space[2],
    paddingBottom: space[2],
    gap: space[3],
  },
  account: { flexDirection: "row" },
  list: {
    paddingHorizontal: layout.screenPadding,
    paddingBottom: space[12],
    gap: LIST_GAP,
  },
  empty: { marginTop: space[10] },
});
