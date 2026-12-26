// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Transaction } from "@monimata/shared-types";
import { FlashList } from "@shopify/flash-list";
import { useMemo, useState, type ReactElement } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  StyleSheet,
  View,
} from "react-native";

import { useCategoryLabels } from "@/features/plan";
import { errorMessage } from "@/lib/api/errors";
import { usePlanCurrency } from "@/lib/plan/currentPlan";
import { groupByDate } from "@/lib/time/day";
import {
  EmptyState,
  LIST_GAP,
  ListSubheader,
  layout,
  positionOf,
  space,
  useTheme,
  type ListPosition,
} from "@/ui";

import type { TransactionPages } from "../api/transactions";
import { TransactionRow } from "./TransactionRow";

type Props = {
  /** What to show (`useTransactions`). */
  list: TransactionPages;
  /** Above the rows, scrolling with them: a title, the search, filters. */
  header: ReactElement;
  /** Names each row's account, where they come from several. */
  accountNames?: Map<string, string>;
  /** Shown when the filters match nothing. */
  empty: { title: string; body: string };
  /** Room at the end for what floats over the list. */
  clearance?: number;
  /** Room at the top, where there's no header bar. */
  top?: number;
};

type Item =
  | { key: string; day: string }
  | { key: string; tx: Transaction; position: ListPosition };

/** Between rows, which FlashList places itself, so a `gap` does nothing. */
function Gap() {
  return <View style={styles.gap} />;
}

/** Transactions under their days, newest first, more as the user scrolls. */
export function TransactionList({
  list,
  header,
  accountNames,
  empty,
  clearance = space[12],
  top = space[2],
}: Props) {
  const { colors } = useTheme();
  const currency = usePlanCurrency();
  const categories = useCategoryLabels();
  const [refreshing, setRefreshing] = useState(false);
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

  return (
    <FlashList
      data={items}
      // A row that scrolls off is used again for one with the same corners:
      // otherwise they'd animate to their new shape in the middle of a scroll.
      getItemType={(item) => ("day" in item ? "day" : item.position)}
      // About a screen ahead. Less leaves gaps in a fast fling; more keeps
      // JavaScript too busy to fill them.
      drawDistance={800}
      // Kept, a transaction added at the top would land out of sight above it.
      maintainVisibleContentPosition={{ disabled: true }}
      ItemSeparatorComponent={Gap}
      keyExtractor={(item) => item.key}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[
        styles.list,
        { paddingTop: top, paddingBottom: clearance },
      ]}
      ListHeaderComponent={header}
      renderItem={({ item }) =>
        "day" in item ? (
          <ListSubheader>{item.day}</ListSubheader>
        ) : (
          <TransactionRow
            tx={item.tx}
            position={item.position}
            currency={currency}
            categories={categories}
            account={accountNames?.get(item.tx.account_id)}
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
        list.data ? (
          <EmptyState {...empty} framed={false} style={styles.empty} />
        ) : list.isError || list.fetchStatus === "paused" ? (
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
        ) : (
          <ActivityIndicator
            accessibilityLabel="Loading transactions"
            color={colors.text.secondary}
            style={styles.empty}
          />
        )
      }
      ListFooterComponent={
        list.isFetchingNextPage ? (
          <ActivityIndicator
            accessibilityLabel="Loading more"
            color={colors.text.secondary}
            style={styles.more}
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
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: layout.screenPadding },
  gap: { height: LIST_GAP },
  empty: { marginTop: space[10] },
  more: { marginVertical: space[4] },
});
