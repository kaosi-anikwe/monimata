// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { BudgetMove } from "@monimata/shared-types";
import { CoinsStacked01 } from "@untitledui/icons/CoinsStacked01";
import { SwitchHorizontal01 } from "@untitledui/icons/SwitchHorizontal01";
import { useQueryClient } from "@tanstack/react-query";
import { Stack, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  View,
} from "react-native";

import { errorMessage } from "@/lib/api/errors";
import { usePlanCurrency } from "@/lib/plan/currentPlan";
import { groupByDay } from "@/lib/time/day";
import {
  Amount,
  EmptyState,
  IconTile,
  ListGroup,
  ListRow,
  ListSubheader,
  SegmentedPill,
  layout,
  space,
  useTheme,
  stackHeader,
} from "@/ui";

import { useBudget } from "../api/budget";
import { refreshBudget, useMoves, type MovesFilter } from "../api/changes";
import { usePlanView } from "../store";
import { moveLines } from "../moves";

const FILTERS = [
  { value: "all", label: "All" },
  { value: "assigned", label: "Assigned" },
  { value: "moved", label: "Moved" },
] as const;

const EMPTY: Record<MovesFilter, { title: string; body: string }> = {
  all: {
    title: "No moves yet",
    body: "Money you assign or move between categories shows up here.",
  },
  assigned: {
    title: "Nothing assigned yet",
    body: "Money you give categories from Ready to Assign shows up here.",
  },
  moved: {
    title: "Nothing moved yet",
    body: "Money you move from one category to another shows up here.",
  },
};

/**
 * Recent moves (Figma 107:24033): money assigned and moved, newest
 * first under each day. Undone changes aren't in it.
 */
export function RecentMovesScreen() {
  const { colors } = useTheme();
  const currency = usePlanCurrency();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<MovesFilter>("all");
  const [refreshing, setRefreshing] = useState(false);
  // From category detail: only that category's moves.
  const { category: categoryId } = useLocalSearchParams<{
    category?: string;
  }>();
  const month = usePlanView((state) => state.month);
  const budget = useBudget(month);
  const categoryName = categoryId
    ? budget.data?.groups
        .flatMap((g) => g.categories)
        .find((c) => c.id === categoryId)?.name
    : undefined;
  const moves = useMoves(filter, categoryId);

  useFocusEffect(
    useCallback(() => {
      void moves.refetch();
      // eslint-disable-next-line react-hooks/exhaustive-deps -- on focus only
    }, []),
  );

  const days = useMemo(
    () => groupByDay(moves.data?.pages.flatMap((p) => p.moves) ?? []),
    [moves.data],
  );

  const row = (move: BudgetMove) => {
    const { title, subtitle } = moveLines(move);
    const between = move.from_category && move.to_category;
    return (
      <ListRow
        key={move.id}
        title={title}
        subtitle={subtitle}
        leading={
          <IconTile icon={between ? SwitchHorizontal01 : CoinsStacked01} />
        }
        trailing={
          <Amount
            amount={move.amount}
            currency={currency}
            variant="titleMedium"
          />
        }
        testID={`move-${move.id}`}
      />
    );
  };

  return (
    <View
      style={[styles.screen, { backgroundColor: colors.background.screen }]}
    >
      <Stack.Screen
        options={stackHeader(
          colors,
          categoryName ? `${categoryName} moves` : "Recent moves",
        )}
      />
      <View style={styles.top}>
        <SegmentedPill
          options={FILTERS}
          value={filter}
          onChange={setFilter}
          accessibilityLabel="Show"
          testID="moves-filter"
        />
      </View>
      {moves.data ? (
        <FlatList
          data={days}
          keyExtractor={(day) => day.label}
          renderItem={({ item }) => (
            <View>
              <ListSubheader>{item.label}</ListSubheader>
              <ListGroup>{item.items.map(row)}</ListGroup>
            </View>
          )}
          contentContainerStyle={styles.list}
          contentInsetAdjustmentBehavior="automatic"
          onEndReached={() => {
            if (moves.hasNextPage && !moves.isFetchingNextPage) {
              void moves.fetchNextPage();
            }
          }}
          onEndReachedThreshold={0.5}
          ListEmptyComponent={
            <EmptyState
              {...EMPTY[filter]}
              framed={false}
              style={styles.empty}
            />
          }
          ListFooterComponent={
            moves.isFetchingNextPage ? (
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
                await refreshBudget(queryClient);
                setRefreshing(false);
              }}
            />
          }
          testID="moves-list"
        />
      ) : moves.isError ? (
        <EmptyState
          title="Recent moves didn't load"
          body={errorMessage(moves.error)}
          action={{ label: "Try again", onPress: () => void moves.refetch() }}
          framed={false}
          style={styles.empty}
        />
      ) : (
        <ActivityIndicator
          accessibilityLabel="Loading"
          color={colors.text.secondary}
          style={styles.more}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  top: { paddingHorizontal: layout.screenPadding, paddingTop: space[2] },
  list: {
    paddingHorizontal: layout.screenPadding,
    paddingTop: space[2],
    paddingBottom: space[12],
  },
  empty: { marginTop: space[12] },
  more: { marginVertical: space[6] },
});
