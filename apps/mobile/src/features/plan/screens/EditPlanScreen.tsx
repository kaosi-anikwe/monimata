import type { BudgetCategory, BudgetGroup } from "@monimata/shared-types";
import { BarChart07 } from "@untitledui/icons/BarChart07";
import { DotsVertical } from "@untitledui/icons/DotsVertical";
import { Plus } from "@untitledui/icons/Plus";
import { SwitchVertical01 } from "@untitledui/icons/SwitchVertical01";
import { Target04 } from "@untitledui/icons/Target04";
import { Stack, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";

import { errorMessage } from "@/lib/api/errors";
import { usePlanCurrency } from "@/lib/plan/currentPlan";
import {
  Amount,
  Button,
  Card,
  Emoji,
  EmptyState,
  Icon,
  ListGroup,
  ListRow,
  Menu,
  Text,
  layout,
  radius,
  sizes,
  space,
  useTheme,
  type UntitledIcon,
  useStacked,
} from "@/ui";

import { useBudget } from "../api/budget";
import { useCreateGroup, useIncome, useUpdateGroup } from "../api/categories";
import { useTarget } from "../api/targets";
import { DeleteGroupSheet } from "../components/DeleteGroupSheet";
import { EditCategorySheet } from "../components/EditCategorySheet";
import { HideGroupSheet } from "../components/HideGroupSheet";
import { IncomeSheet } from "../components/IncomeSheet";
import { NameSheet } from "../components/NameSheet";
import { NewCategorySheet } from "../components/NewCategorySheet";
import { TargetSheet } from "../components/TargetSheet";
import { stackHeader } from "../header";
import { usePlanView } from "../store";

type Open =
  | { sheet: "newCategory" }
  | { sheet: "newGroup" }
  | { sheet: "income" }
  | { sheet: "rename"; group: BudgetGroup }
  | { sheet: "hide"; group: BudgetGroup }
  | { sheet: "delete"; group: BudgetGroup }
  | { sheet: "category"; category: BudgetCategory; groupId: string }
  | { sheet: "target"; category: BudgetCategory }
  | null;

/**
 * Edit plan (Figma 110:26202, 7h): what the plan costs and brings in, and
 * its groups and categories to create, rename, hide, delete and reorder.
 * Every action takes effect at once (Q107), and each category's target is
 * set from its row (Q127).
 */
export function EditPlanScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const currency = usePlanCurrency();
  const month = usePlanView((state) => state.month);
  const budget = useBudget(month);
  const income = useIncome();
  const createGroup = useCreateGroup();
  const updateGroup = useUpdateGroup();
  const [open, setOpenState] = useState<Open>(null);
  const [openings, setOpenings] = useState(0);
  const setOpen = (next: Open) => {
    if (next) setOpenings((n) => n + 1);
    setOpenState(next);
  };
  const [lastGroup, setLastGroup] = useState<string | null>(null);
  // Kept after the sheet closes, so it can animate away.
  const [targeting, setTargeting] = useState<BudgetCategory | null>(null);
  const target = useTarget(targeting?.id ?? "");
  const openTarget = (category: BudgetCategory) => {
    setTargeting(category);
    setOpen({ sheet: "target", category });
  };

  const groups = useMemo(() => budget.data?.groups ?? [], [budget.data]);
  const shownGroups = groups.filter((g) => !g.is_hidden);
  const hiddenGroups = groups.filter((g) => g.is_hidden);
  const hiddenCategories = shownGroups.flatMap((g) =>
    g.categories
      .filter((c) => c.is_hidden)
      .map((category) => ({ category, groupId: g.id })),
  );
  const everyCategory = useMemo(
    () => groups.flatMap((g) => g.categories),
    [groups],
  );

  const editing = open?.sheet === "category" ? open : null;
  const groupOf = (open as { group?: BudgetGroup } | null)?.group ?? null;

  return (
    <View
      style={[styles.screen, { backgroundColor: colors.background.screen }]}
    >
      <Stack.Screen
        options={{
          ...stackHeader(colors, "Edit plan"),
          headerRight: () => (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.back()}
              hitSlop={space[2]}
              testID="edit-plan-done"
            >
              <Text variant="labelLarge" tone="brand">
                Done
              </Text>
            </Pressable>
          ),
        }}
      />
      {budget.data ? (
        <ScrollView contentContainerStyle={styles.content} testID="edit-plan">
          <Card style={styles.summary}>
            <View style={styles.summaryTop}>
              <View style={styles.flex}>
                <Text variant="bodyMedium" tone="secondary">
                  Cost to be me
                </Text>
                <Text variant="headlineSmall">
                  <Amount
                    amount={budget.data.cost_to_be_me ?? 0}
                    currency={currency}
                    variant="headlineSmall"
                  />
                  <Text variant="bodyMedium" tone="secondary">
                    {" "}
                    /month
                  </Text>
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Reorder"
                onPress={() => router.push("/reorder")}
                style={[
                  styles.square,
                  { backgroundColor: colors.background.subtle },
                ]}
                testID="edit-plan-reorder"
              >
                <Icon icon={SwitchVertical01} size="md" />
              </Pressable>
              <Menu
                accessibilityLabel="Add"
                icon={Plus}
                sections={[
                  {
                    items: [
                      { id: "category", title: "New category" },
                      { id: "group", title: "New group" },
                    ],
                  },
                ]}
                onSelect={(id) =>
                  setOpen({
                    sheet: id === "group" ? "newGroup" : "newCategory",
                  })
                }
                testID="edit-plan-add"
              />
            </View>
            <View style={styles.tiles}>
              <Tile
                label="Monthly Income"
                icon={BarChart07}
                amount={income.data?.total ?? null}
                currency={currency}
                onPress={() => setOpen({ sheet: "income" })}
                testID="edit-plan-income"
              />
              <Tile
                label="Monthly Targets"
                icon={Target04}
                amount={budget.data.targets_this_month ?? 0}
                currency={currency}
              />
            </View>
          </Card>

          {shownGroups.map((group) => (
            <GroupCard
              key={group.id}
              group={group}
              currency={currency}
              onMenu={(action) =>
                action === "show"
                  ? updateGroup.mutate({ id: group.id, is_hidden: false })
                  : setOpen({ sheet: action, group })
              }
              onCategory={(category) =>
                setOpen({ sheet: "category", category, groupId: group.id })
              }
              onTarget={openTarget}
            />
          ))}
          {shownGroups.length === 0 ? (
            <EmptyState
              title="No categories yet"
              body="Make a group, then give it categories."
              action={{
                label: "New group",
                onPress: () => setOpen({ sheet: "newGroup" }),
              }}
            />
          ) : null}

          {hiddenGroups.length > 0 || hiddenCategories.length > 0 ? (
            <View style={styles.hidden}>
              <Text variant="titleMedium">Hidden</Text>
              {hiddenGroups.map((group) => (
                <GroupCard
                  key={group.id}
                  group={group}
                  currency={currency}
                  onMenu={(action) =>
                    action === "show"
                      ? updateGroup.mutate({ id: group.id, is_hidden: false })
                      : setOpen({ sheet: action, group })
                  }
                  onCategory={(category) =>
                    setOpen({ sheet: "category", category, groupId: group.id })
                  }
                  onTarget={openTarget}
                />
              ))}
              {hiddenCategories.length > 0 ? (
                <ListGroup title="Hidden categories">
                  {hiddenCategories.map(({ category, groupId }) => (
                    <CategoryEditRow
                      key={category.id}
                      category={category}
                      currency={currency}
                      onPress={() =>
                        setOpen({ sheet: "category", category, groupId })
                      }
                      onTarget={() => openTarget(category)}
                    />
                  ))}
                </ListGroup>
              ) : null}
            </View>
          ) : null}
        </ScrollView>
      ) : budget.isError ? (
        <EmptyState
          title="Your plan didn't load"
          body={errorMessage(budget.error)}
          action={{ label: "Try again", onPress: () => void budget.refetch() }}
        />
      ) : (
        <ActivityIndicator
          accessibilityLabel="Loading your plan"
          color={colors.text.secondary}
          style={styles.loading}
        />
      )}

      <NewCategorySheet
        key={`new-category-${openings}`}
        isPresented={open?.sheet === "newCategory"}
        onDismiss={() => setOpen(null)}
        groups={shownGroups}
        groupId={lastGroup}
        onCreated={setLastGroup}
      />
      <NameSheet
        key={`new-group-${openings}`}
        isPresented={open?.sheet === "newGroup"}
        onDismiss={() => setOpen(null)}
        title="New group"
        subtitle="Groups gather categories: Bills, Everyday, Savings"
        label="Group name"
        saveLabel="Create group"
        onSave={(name) => createGroup.mutateAsync(name)}
        testID="new-group"
      />
      <NameSheet
        key={`rename-${openings}`}
        isPresented={open?.sheet === "rename"}
        onDismiss={() => setOpen(null)}
        title="Rename group"
        label="Group name"
        initial={groupOf?.name ?? ""}
        saveLabel="Save"
        onSave={(name) =>
          updateGroup.mutateAsync({ id: groupOf?.id ?? "", name })
        }
        testID="rename-group"
      />
      <HideGroupSheet
        isPresented={open?.sheet === "hide"}
        onDismiss={() => setOpen(null)}
        name={groupOf?.name ?? ""}
        onConfirm={() => {
          if (groupOf) updateGroup.mutate({ id: groupOf.id, is_hidden: true });
        }}
      />
      <DeleteGroupSheet
        key={`delete-${openings}`}
        isPresented={open?.sheet === "delete"}
        onDismiss={() => setOpen(null)}
        group={groupOf}
        others={groups.filter((g) => g.id !== groupOf?.id)}
      />
      <EditCategorySheet
        key={`category-${openings}`}
        isPresented={editing !== null}
        onDismiss={() => setOpen(null)}
        category={editing?.category ?? null}
        groupId={editing?.groupId ?? null}
        groups={groups}
        others={everyCategory.filter((c) => c.id !== editing?.category.id)}
        month={month}
      />
      {targeting ? (
        <TargetSheet
          // Starts again once its target has loaded.
          key={`target-${openings}-${target.data ? "set" : "none"}`}
          isPresented={
            open?.sheet === "target" &&
            (targeting.cost_per_month == null || target.data !== undefined)
          }
          onDismiss={() => setOpen(null)}
          category={targeting}
          target={target.data}
          currency={currency}
        />
      ) : null}
      <IncomeSheet
        key={`income-${openings}`}
        isPresented={open?.sheet === "income"}
        onDismiss={() => setOpen(null)}
        sources={income.data?.sources ?? []}
        currency={currency}
      />
    </View>
  );
}

function Tile({
  label,
  icon,
  amount,
  currency,
  onPress,
  testID,
}: {
  label: string;
  icon: UntitledIcon;
  amount: number | null;
  currency: string;
  onPress?: () => void;
  testID?: string;
}) {
  const { colors } = useTheme();
  // Large text: one tile per line, so an amount never breaks.
  const stacked = useStacked();
  const body = (
    <>
      <View style={styles.tileTop}>
        <Text variant="bodySmall" tone="secondary" style={styles.flex}>
          {label}
        </Text>
        <Icon icon={icon} size="sm" tone="positive" />
      </View>
      {amount === null ? (
        <Text variant="titleMedium" tone="secondary">
          —
        </Text>
      ) : (
        <Amount amount={amount} currency={currency} variant="titleMedium" />
      )}
    </>
  );
  const style = [
    styles.tile,
    stacked && styles.tileStacked,
    { backgroundColor: colors.background.subtle },
  ];
  return onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Shows where it comes from"
      onPress={onPress}
      style={({ pressed }) => [style, pressed && styles.pressed]}
      testID={testID}
    >
      {body}
    </Pressable>
  ) : (
    <View accessible style={style}>
      {body}
    </View>
  );
}

type GroupAction = "rename" | "hide" | "show" | "delete";

function GroupCard({
  group,
  currency,
  onMenu,
  onCategory,
  onTarget,
}: {
  group: BudgetGroup;
  currency: string;
  onMenu: (action: GroupAction) => void;
  onCategory: (category: BudgetCategory) => void;
  onTarget: (category: BudgetCategory) => void;
}) {
  const visible = group.is_hidden
    ? group.categories
    : group.categories.filter((c) => !c.is_hidden);
  const total = visible.reduce((sum, c) => sum + (c.cost_per_month ?? 0), 0);
  return (
    <View style={styles.group} testID={`edit-group-${group.id}`}>
      <View style={styles.groupHead}>
        <View style={styles.flex}>
          <Text variant="titleMedium">{group.name}</Text>
          <Text variant="bodySmall" tone="secondary">
            Total{" "}
            <Amount
              amount={total}
              currency={currency}
              variant="bodySmall"
              tone="secondary"
            />
            /month
          </Text>
        </View>
        <Menu
          accessibilityLabel={`${group.name} options`}
          icon={DotsVertical}
          sections={[
            {
              items: [
                group.is_hidden
                  ? { id: "show", title: "Show group" }
                  : { id: "hide", title: "Hide group" },
                { id: "delete", title: "Delete group", destructive: true },
                { id: "rename", title: "Rename" },
              ],
            },
          ]}
          onSelect={(id) => onMenu(id as GroupAction)}
          testID={`edit-group-menu-${group.id}`}
        />
      </View>
      {visible.length > 0 ? (
        <ListGroup>
          {visible.map((category) => (
            <CategoryEditRow
              key={category.id}
              category={category}
              currency={currency}
              onPress={() => onCategory(category)}
              onTarget={() => onTarget(category)}
            />
          ))}
        </ListGroup>
      ) : (
        <Text variant="bodyMedium" tone="secondary">
          No categories in this group yet.
        </Text>
      )}
    </View>
  );
}

function CategoryEditRow({
  category,
  currency,
  onPress,
  onTarget,
}: {
  category: BudgetCategory;
  currency: string;
  onPress: () => void;
  onTarget: () => void;
}) {
  const hasTarget = category.cost_per_month != null;
  const subtitle = category.snoozed ? (
    "Snoozed this month"
  ) : hasTarget ? (
    <Text variant="bodyMedium" tone="secondary">
      Target{" "}
      <Amount
        amount={category.cost_per_month ?? 0}
        currency={currency}
        variant="bodyMedium"
        tone="secondary"
      />{" "}
      a month
    </Text>
  ) : (
    "No target"
  );
  return (
    <ListRow
      title={category.name}
      subtitle={subtitle}
      leading={<Emoji emoji={category.emoji ?? "•"} box={sizes.iconTile} />}
      trailing={
        <Button
          label={hasTarget ? "Edit target" : "Add target"}
          size="sm"
          variant="secondary"
          accessibilityLabel={`${hasTarget ? "Edit" : "Add"} ${category.name}'s target`}
          onPress={onTarget}
          testID={`edit-target-${category.id}`}
        />
      }
      onPress={onPress}
      accessibilityHint="Edit its name, emoji and group, hide or delete it"
      testID={`edit-category-${category.id}`}
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    padding: layout.screenPadding,
    paddingBottom: space[12],
    gap: layout.sectionGap,
  },
  loading: { marginTop: space[12] },
  flex: { flex: 1 },
  summary: { gap: space[3] },
  summaryTop: { flexDirection: "row", alignItems: "center", gap: space[2] },
  square: {
    width: sizes.iconButton,
    height: sizes.iconButton,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  tiles: { flexDirection: "row", flexWrap: "wrap", gap: space[2] },
  tile: {
    flexGrow: 1,
    flexBasis: 140,
    gap: space[2],
    padding: space[3],
    borderRadius: radius.md,
  },
  tileStacked: { flexBasis: "100%" },
  tileTop: { flexDirection: "row", alignItems: "center", gap: space[2] },
  pressed: { opacity: 0.6 },
  group: { gap: space[2] },
  groupHead: { flexDirection: "row", alignItems: "center", gap: space[2] },
  hidden: { gap: space[3] },
});
