// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { BudgetCategory } from "@monimata/shared-types";
import { Coins03 } from "@untitledui/icons/Coins03";
import { Hourglass01 } from "@untitledui/icons/Hourglass01";
import { Plus } from "@untitledui/icons/Plus";
import { ScissorsCut01 } from "@untitledui/icons/ScissorsCut01";
import { useMemo, useState } from "react";
import { FlatList, StyleSheet, View } from "react-native";

import { useBudget } from "@/features/plan/api/budget";
import { useNewCategory } from "@/features/plan/components/NewCategorySheet";
import { currentMonth } from "@/features/plan/month";
import {
  Amount,
  IconTile,
  ListGroup,
  ListRow,
  ListSubheader,
  SearchField,
  Sheet,
  SheetEnd,
  sheetScroll,
  Text,
  positionOf,
  space,
  type ListPosition,
} from "@/ui";

type Props = {
  isPresented: boolean;
  onDismiss: () => void;
  currency: string;
  selected: string | null;
  /** Null: no category. What that means is `none`'s to say. */
  onPick: (categoryId: string | null) => void;
  /** Offers no category: money in goes to Ready to Assign, money out waits in
   * Review, and `ready` is Ready to Assign itself. Left out where one is
   * needed. */
  none?: keyof typeof NONE;
  /** Offers splitting between several. */
  onSplit?: () => void;
};

const NONE = {
  income: {
    icon: Coins03,
    title: "Ready to Assign",
    subtitle: "Income to give a job in your plan",
  },
  ready: {
    icon: Coins03,
    title: "Ready to Assign",
    subtitle: "What's left to give a job in your plan",
  },
  later: {
    icon: Hourglass01,
    title: "Not sure",
    subtitle: "Leave it in Review for later",
  },
} as const;

type Item =
  | { key: string; group: string }
  | { key: string; category: BudgetCategory; position: ListPosition };

/**
 * Choosing a category (Figma 127:39577): the Plan's, by group, with what each
 * has left. A tap chooses and closes. One that isn't there can be made on the
 * spot, and is then the one chosen. Give it a new `key` for each opening.
 */
export function CategoryPicker({
  isPresented,
  onDismiss,
  currency,
  selected,
  onPick,
  none,
  onSplit,
}: Props) {
  const budget = useBudget(currentMonth());
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const searched = query.trim();
  const groups = useMemo(
    () => (budget.data?.groups ?? []).filter((g) => !g.is_hidden),
    [budget.data],
  );
  const items = useMemo(() => {
    const q = searched.toLowerCase();
    return groups.flatMap((g): Item[] => {
      const inGroup = g.categories.filter(
        (c) => !c.is_hidden && (!q || c.name.toLowerCase().includes(q)),
      );
      return inGroup.length === 0
        ? []
        : [
            { key: `group-${g.id}`, group: g.name },
            ...inGroup.map((category, i) => ({
              key: category.id,
              category,
              position: positionOf(i, inGroup.length),
            })),
          ];
    });
  }, [groups, searched]);

  const pick = (id: string | null) => {
    onPick(id);
    onDismiss();
  };
  const made = useNewCategory({
    groups,
    groupId:
      groups.find((g) => g.categories.some((c) => c.id === selected))?.id ??
      null,
    onCreated: ({ id }) => pick(id),
    onBack: () => setCreating(false),
  });
  // Named what was searched for, unless there's one called exactly that.
  const exact = items.some(
    (item) =>
      "category" in item &&
      item.category.name.toLowerCase() === searched.toLowerCase(),
  );
  const create =
    groups.length === 0 || exact ? null : (
      <ListRow
        leading={<IconTile icon={Plus} />}
        title={searched ? `Create “${searched}”` : "New category"}
        onPress={() => {
          made.start(searched);
          setCreating(true);
        }}
        testID="category-new"
      />
    );

  // The same sheet, so it changes in place.
  if (creating) {
    return (
      <Sheet
        isPresented={isPresented}
        onDismiss={onDismiss}
        testID="category-picker"
        {...made.sheet}
      />
    );
  }

  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      title="Category"
      size="tall"
      testID="category-picker"
    >
      <View style={styles.body}>
        <SearchField
          value={query}
          onChangeText={setQuery}
          placeholder="Search categories"
          autoCorrect={false}
        />
        <FlatList
          data={items}
          keyExtractor={(item) => item.key}
          keyboardShouldPersistTaps="handled"
          style={sheetScroll.view}
          contentContainerStyle={sheetScroll.content}
          ListHeaderComponent={
            searched ? undefined : (
              <ListGroup>
                {onSplit ? (
                  <ListRow
                    leading={<IconTile icon={ScissorsCut01} />}
                    title="Split"
                    subtitle="Between two or more categories"
                    onPress={() => {
                      onSplit();
                      onDismiss();
                    }}
                    testID="category-split"
                  />
                ) : null}
                {none ? (
                  <ListRow
                    leading={<IconTile icon={NONE[none].icon} />}
                    title={NONE[none].title}
                    subtitle={NONE[none].subtitle}
                    accessory={selected === null ? "check" : undefined}
                    onPress={() => pick(null)}
                    testID="category-none"
                  />
                ) : null}
                {create}
              </ListGroup>
            )
          }
          renderItem={({ item }) =>
            "group" in item ? (
              <ListSubheader>{item.group}</ListSubheader>
            ) : (
              <ListRow
                position={item.position}
                leading={<IconTile icon={item.category.emoji ?? "📁"} />}
                title={item.category.name}
                trailing={
                  <Amount
                    amount={item.category.available}
                    currency={currency}
                    variant="bodyMedium"
                    tone={item.category.available < 0 ? "danger" : "secondary"}
                  />
                }
                accessory={item.category.id === selected ? "check" : undefined}
                onPress={() => pick(item.category.id)}
                testID={`category-${item.category.id}`}
              />
            )
          }
          ListFooterComponent={
            <>
              {searched && budget.data && create ? (
                <ListGroup style={styles.create}>{create}</ListGroup>
              ) : null}
              <SheetEnd />
            </>
          }
          ListEmptyComponent={
            budget.data ? (
              <Text tone="secondary" style={styles.empty}>
                No category called “{searched}”
              </Text>
            ) : undefined
          }
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, gap: space[3] },
  create: { marginTop: space[4] },
  empty: { textAlign: "center", marginTop: space[6] },
});
