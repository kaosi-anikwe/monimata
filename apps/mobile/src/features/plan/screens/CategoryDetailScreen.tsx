// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { BudgetCategory, CategoryTarget } from "@monimata/shared-types";
import { List } from "@untitledui/icons/List";
import { Plus } from "@untitledui/icons/Plus";
import { SwitchHorizontal01 } from "@untitledui/icons/SwitchHorizontal01";
import { Target04 } from "@untitledui/icons/Target04";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import {
  AccessibilityInfo,
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";

import {
  NudgeRow,
  NudgeSheet,
  useCategoryNudges,
  useNudgeSheet,
} from "@/features/nudges";
import { useTransactions } from "@/features/transactions/api/transactions";
import {
  useAddTransactionAction,
  TransactionSnackbar,
} from "@/features/transactions/components/AddTransactionButton";
import { errorMessage } from "@/lib/api/errors";
import { usePlanCurrency } from "@/lib/plan/currentPlan";
import {
  LIST_GAP,
  positionOf,
  Amount,
  Badge,
  Button,
  Card,
  EmptyState,
  HideAmounts,
  Icon,
  IconTile,
  ListGroup,
  ListRow,
  ProgressBar,
  Snackbar,
  SnackbarSlot,
  Text,
  layout,
  radius,
  sizes,
  space,
  useTheme,
  type BadgeTone,
  type UntitledIcon,
  useStacked,
  Divider,
  headerActions,
  stackHeader,
} from "@/ui";

import { useBudget } from "../api/budget";
import { useSnooze } from "../api/categories";
import { useUndoRedo } from "../api/changes";
import { useTarget } from "../api/targets";
import { AssignSheet } from "../components/AssignSheet";
import { EditCategorySheet } from "../components/EditCategorySheet";
import { TargetSheet } from "../components/TargetSheet";
import {
  addMonths,
  daysOf,
  longMonthLabel,
  monthName,
  parseMonth,
  type Month,
} from "../month";
import { categoryLook, targetShare, type CategoryState } from "../status";
import { usePlanView } from "../store";
import { hasEnded, targetCadence } from "../target";
import { dismissNotice, useUndoStack } from "../undo";

type Open = "edit" | "target" | "assign" | "move" | null;

/**
 * Category detail (Figma 115:30538): a category's month, its target,
 * moving money in or out, its moves and its unread Nudges, for the month
 * the Plan shows.
 */
export function CategoryDetailScreen() {
  const { colors } = useTheme();
  const stacked = useStacked();
  const router = useRouter();
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const month = usePlanView((state) => state.month);
  const currency = usePlanCurrency();
  const budget = useBudget(month);
  const target = useTarget(id);
  const nudges = useCategoryNudges({ categoryId: id });
  const nudgeSheet = useNudgeSheet();
  const spent = useTransactions({ categoryId: id, ...daysOf(month) });
  const count = spent.data?.pages[0]?.total;
  const notice = useUndoStack((state) => state.notice);
  const { undo, redo } = useUndoRedo();
  const [open, setOpenState] = useState<Open>(null);
  const [openings, setOpenings] = useState(0);
  const setOpen = (next: Open) => {
    if (next) setOpenings((n) => n + 1);
    setOpenState(next);
  };

  const groups = useMemo(() => budget.data?.groups ?? [], [budget.data]);
  const group = groups.find((g) => g.categories.some((c) => c.id === id));
  const category = group?.categories.find((c) => c.id === id) ?? null;
  const shownCategories = useMemo(
    () =>
      groups
        .filter((g) => !g.is_hidden)
        .flatMap((g) => g.categories.filter((c) => !c.is_hidden)),
    [groups],
  );

  const add = useAddTransactionAction({ categoryId: id });

  const header = (
    <Stack.Screen
      options={{
        ...stackHeader(colors, category?.name ?? ""),
        ...headerActions(
          colors,
          category
            ? [
                add,
                {
                  icon: "edit",
                  accessibilityLabel: `Edit ${category.name}`,
                  onPress: () => setOpen("edit"),
                  testID: "category-edit",
                },
              ]
            : [],
        ),
      }}
    />
  );

  if (!category) {
    return (
      <View
        style={[styles.screen, { backgroundColor: colors.background.screen }]}
      >
        {header}
        {budget.isError ? (
          <EmptyState
            title="This category didn't load"
            body={errorMessage(budget.error)}
            action={{
              label: "Try again",
              onPress: () => void budget.refetch(),
            }}
            style={styles.alone}
          />
        ) : budget.data ? (
          <EmptyState
            title="This category is gone"
            body="It was deleted, or merged into another one."
            action={{ label: "Back to the Plan", onPress: () => router.back() }}
            style={styles.alone}
          />
        ) : (
          <ActivityIndicator
            accessibilityLabel="Loading the category"
            color={colors.text.secondary}
            style={styles.loading}
          />
        )}
      </View>
    );
  }

  const look = categoryLook(category);
  const badge = BADGES[look.state.kind];

  return (
    <View
      style={[styles.screen, { backgroundColor: colors.background.screen }]}
    >
      {header}
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        testID="category-detail"
      >
        <Card padded style={styles.available}>
          <View style={[styles.availableTop, stacked && styles.column]}>
            <View style={styles.availableText}>
              <View style={styles.amount}>
                <Amount
                  amount={category.available}
                  currency={currency}
                  variant="headlineSmall"
                  tone={category.available < 0 ? "danger" : "primary"}
                  style={styles.shrink}
                />
                <HideAmounts />
              </View>
              <Text variant="bodyMedium" tone="secondary">
                Available
              </Text>
            </View>
            {badge ? <Badge label={badge.label} tone={badge.tone} /> : null}
          </View>
          <Divider />
          {/* How Available adds up, in that order. */}
          <View>
            <Figure
              label="Carried over"
              amount={category.carried_over}
              currency={currency}
            />
            <Figure
              label={`Assigned in ${monthName(parseMonth(month).index)}`}
              amount={category.assigned}
              currency={currency}
            />
            <Figure
              label="Activity"
              amount={category.activity}
              currency={currency}
            />
            {/* Why it can need money without a target. */}
            {category.repeats_due ? (
              <Figure
                label="Repeats still due"
                amount={category.repeats_due}
                currency={currency}
              />
            ) : null}
          </View>
        </Card>

        <TargetCard
          category={category}
          target={target.data}
          ended={hasEnded(category, month)}
          state={look.state}
          share={targetShare(look)}
          currency={currency}
          month={month}
          onEdit={() => setOpen("target")}
        />

        <View style={styles.section}>
          <Text variant="titleMedium" accessibilityRole="header">
            Actions
          </Text>
          <View style={styles.actions}>
            <Action
              icon={Plus}
              label="Assign"
              onPress={() => setOpen("assign")}
              testID="category-assign"
            />
            <Action
              icon={SwitchHorizontal01}
              label="Move money"
              onPress={() => setOpen("move")}
              testID="category-move"
            />
          </View>
        </View>

        <View style={styles.section}>
          <Text variant="titleMedium" accessibilityRole="header">
            Recent activity
          </Text>
          <ListGroup>
            <ListRow
              leading={<IconTile icon={List} />}
              title={
                count === undefined
                  ? "Transactions"
                  : `${count} ${count === 1 ? "transaction" : "transactions"}`
              }
              subtitle={`In ${longMonthLabel(month)}`}
              accessory="chevron"
              onPress={() =>
                router.push({
                  pathname: "/category/[id]/transactions",
                  params: { id, month },
                })
              }
              testID="category-transactions"
            />
            <ListRow
              leading={<IconTile icon={SwitchHorizontal01} />}
              title={`${category.moves ?? 0} ${category.moves === 1 ? "move" : "moves"}`}
              subtitle={`Moves in ${longMonthLabel(month)}`}
              accessory="chevron"
              onPress={() =>
                router.push({ pathname: "/moves", params: { category: id } })
              }
              testID="category-moves"
            />
          </ListGroup>
        </View>

        {nudges.data && nudges.data.length > 0 ? (
          <View style={styles.section}>
            <Text variant="titleMedium" accessibilityRole="header">
              Nudges
            </Text>
            <View style={styles.nudges}>
              {nudges.data.map((nudge, i, all) => (
                <NudgeRow
                  key={nudge.id}
                  nudge={nudge}
                  position={positionOf(i, all.length)}
                  onPress={() => nudgeSheet.open(nudge)}
                />
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>

      <EditCategorySheet
        key={`edit-${openings}`}
        isPresented={open === "edit"}
        onDismiss={() => setOpen(null)}
        category={category}
        groupId={group?.id ?? null}
        groups={groups}
        others={shownCategories.filter((c) => c.id !== id)}
        month={month}
      />
      <TargetSheet
        key={`target-${openings}`}
        isPresented={open === "target"}
        onDismiss={() => setOpen(null)}
        category={category}
        target={target.data}
        currency={currency}
      />
      <AssignSheet
        key={`assign-${openings}`}
        isPresented={open === "assign" || open === "move"}
        onDismiss={() => setOpen(null)}
        month={month}
        currency={currency}
        categories={shownCategories}
        readyToAssign={budget.data?.tbb ?? 0}
        to={open === "assign" ? id : undefined}
        from={open === "move" ? id : undefined}
      />
      <NudgeSheet {...nudgeSheet.props} here="category" />
      <SnackbarSlot>
        {notice ? (
          <Snackbar
            key={notice.key}
            message={notice.message}
            action={{
              label: notice.action === "undo" ? "Undo" : "Redo",
              onPress: notice.action === "undo" ? undo : redo,
            }}
            onHide={() => dismissNotice(notice.key)}
            testID="category-snackbar"
          />
        ) : null}
      </SnackbarSlot>
      <TransactionSnackbar />
    </View>
  );
}

const BADGES: Record<
  CategoryState["kind"],
  { label: string; tone: BadgeTone } | null
> = {
  overspent: { label: "Overspent", tone: "danger" },
  underfunded: { label: "Underfunded", tone: "warning" },
  funded: { label: "Fully funded", tone: "positive" },
  snoozed: { label: "Snoozed", tone: "neutral" },
  unassigned: null,
  spent: null,
  ready: null,
};

function Figure({
  label,
  amount,
  currency,
}: {
  label: string;
  amount: number;
  currency: string;
}) {
  return (
    <ListRow
      title={label}
      trailing={
        <Amount amount={amount} currency={currency} variant="bodyLarge" />
      }
    />
  );
}

function Action({
  icon,
  label,
  onPress,
  testID,
}: {
  icon: UntitledIcon;
  label: string;
  onPress: () => void;
  testID: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.action,
        {
          backgroundColor: colors.background.card,
          borderColor: colors.border.default,
        },
        pressed && styles.pressed,
      ]}
    >
      <Icon icon={icon} size="md" />
      <Text variant="labelLarge" tone="secondary">
        {label}
      </Text>
    </Pressable>
  );
}

/** The dark-green target card, or its "Add a target" prompt. */
function TargetCard({
  category,
  target,
  ended,
  state,
  share,
  currency,
  month,
  onEdit,
}: {
  category: BudgetCategory;
  target: CategoryTarget | null | undefined;
  state: CategoryState;
  /** Its date has passed, so it asks for nothing. */
  ended: boolean;
  /** How much of the target it has, 0 to 1. */
  share: number;
  currency: string;
  month: Month;
  onEdit: () => void;
}) {
  const { colors } = useTheme();
  const stacked = useStacked();
  const snooze = useSnooze();
  const snoozed = category.snoozed === true;
  const next = monthName(parseMonth(addMonths(month, 1)).index);
  const [from, to] = colors.gradient.targetCard;
  const brand = {
    backgroundColor: from,
    experimental_backgroundImage: `linear-gradient(112deg, ${from}, ${to})`,
  };
  const hasTarget = category.target_amount != null;

  if (!hasTarget) {
    return (
      <Card padded style={[styles.target, brand]}>
        <View style={styles.targetTitle}>
          <Icon icon={Target04} size="md" color={colors.text.onBrandCard} />
          <Text variant="titleMedium" tone="onBrandCardStrong">
            Add a target
          </Text>
        </View>
        <Text tone="onBrandCard">
          Say what {category.name} needs, and the Plan tells you what to assign
          each month.
        </Text>
        <Button
          label="Add target"
          size="sm"
          onPress={onEdit}
          style={styles.selfStart}
          testID="category-add-target"
        />
      </Card>
    );
  }

  const percent = Math.round(share * 100);
  return (
    <Card padded style={[styles.target, brand]} testID="category-target">
      <View style={styles.targetTitle}>
        <Icon icon={Target04} size="md" color={colors.text.onBrandCard} />
        <Text variant="titleMedium" tone="onBrandCardStrong">
          {category.name} target
        </Text>
      </View>
      {target?.reason ? <Text tone="onBrandCard">{target.reason}</Text> : null}
      <View style={[styles.targetFigures, stacked && styles.column]}>
        <Text variant="headlineSmall" tone="onBrandCardStrong">
          {ended ? "Ended" : snoozed ? "Snoozed" : `${percent}%`}
        </Text>
        <Text
          variant="bodyMedium"
          tone="onBrandCard"
          style={!stacked && styles.cadence}
        >
          <Amount
            amount={category.target_amount ?? 0}
            currency={currency}
            variant="bodyMedium"
            tone="onBrandCard"
          />{" "}
          {targetCadence({
            frequency: category.target_frequency as CategoryTarget["frequency"],
            target_date: category.target_date,
          })}
        </Text>
      </View>
      {ended || snoozed ? null : (
        <ProgressBar
          value={share}
          size="lg"
          glow
          accessibilityLabel={`${category.name} target, ${percent}% funded`}
        />
      )}
      <Text variant="bodyMedium" tone="onBrandCard">
        {ended ? (
          "Edit it to save by a new date"
        ) : snoozed ? (
          `It asks for nothing until ${next}`
        ) : (
          <TargetLine state={state} currency={currency} />
        )}
      </Text>
      <View style={styles.targetActions}>
        <Button
          label="Edit target"
          size="sm"
          onPress={onEdit}
          style={styles.centered}
          testID="category-edit-target"
        />
        {/* Quieter than Edit target. One that has ended asks for nothing already. */}
        {ended && !snoozed ? null : (
          <Pressable
            accessibilityRole="button"
            accessibilityHint={
              snoozed
                ? "The target asks for its money again"
                : `The target asks for nothing in ${longMonthLabel(month)}`
            }
            accessibilityState={{
              busy: snooze.isPending,
              disabled: snooze.isPending,
            }}
            disabled={snooze.isPending}
            onPress={() =>
              snooze.mutate(
                { id: category.id, month, snoozed: !snoozed },
                {
                  onSuccess: () =>
                    AccessibilityInfo.announceForAccessibility(
                      snoozed ? "Snooze ended" : `Snoozed until ${next}`,
                    ),
                },
              )
            }
            testID="category-snooze"
            style={({ pressed }) => [
              styles.snooze,
              (pressed || snooze.isPending) && styles.pressed,
            ]}
          >
            <Text variant="labelLarge" tone="onBrandCardStrong">
              {snoozed ? "End snooze" : "Snooze this month"}
            </Text>
          </Pressable>
        )}
      </View>
      {snooze.error ? (
        <Text tone="onBrandCardStrong" accessibilityRole="alert">
          {errorMessage(snooze.error)}
        </Text>
      ) : null}
    </Card>
  );
}

function TargetLine({
  state,
  currency,
}: {
  state: CategoryState;
  currency: string;
}) {
  switch (state.kind) {
    case "underfunded":
      return (
        <>
          <Amount
            amount={state.amount}
            currency={currency}
            variant="bodyMedium"
            tone="onBrandCard"
          />{" "}
          more needed this month
        </>
      );
    case "overspent":
      return (
        <>
          <Amount
            amount={state.amount}
            currency={currency}
            variant="bodyMedium"
            tone="onBrandCard"
          />{" "}
          overspent
        </>
      );
    default:
      return "You've assigned everything 🎉";
  }
}

const styles = StyleSheet.create({
  nudges: { gap: LIST_GAP },
  screen: { flex: 1 },
  content: {
    padding: layout.screenPadding,
    paddingBottom: space[12],
    gap: layout.sectionGap,
  },
  loading: { marginTop: space[10] },
  // With no page around it to give it margins.
  alone: { margin: layout.screenPadding },
  available: { gap: space[3] },
  availableTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space[3],
  },
  availableText: { flex: 1, gap: space[1] },
  amount: { flexDirection: "row", alignItems: "center", gap: space[2] },
  shrink: { flexShrink: 1 },
  column: { flexDirection: "column", alignItems: "flex-start" },
  target: { borderWidth: 0, gap: space[3] },
  targetTitle: { flexDirection: "row", alignItems: "center", gap: space[2] },
  targetFigures: {
    flexDirection: "row",
    alignItems: "baseline",
    flexWrap: "wrap",
    gap: space[2],
  },
  cadence: { flex: 1, textAlign: "right" },
  targetActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    columnGap: space[4],
  },
  centered: { alignSelf: "center" },
  snooze: { minHeight: sizes.touchTarget, justifyContent: "center" },
  selfStart: { alignSelf: "flex-start" },
  section: { gap: space[3] },
  actions: { flexDirection: "row", gap: space[2] },
  action: {
    flex: 1,
    alignItems: "center",
    gap: space[2],
    paddingVertical: space[4],
    borderWidth: 1,
    borderRadius: radius.lg,
    borderCurve: "continuous",
  },
  pressed: { opacity: 0.6 },
});
