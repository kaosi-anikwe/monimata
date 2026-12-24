import { Plus } from "@untitledui/icons/Plus";
import { WifiOff } from "@untitledui/icons/WifiOff";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import Animated, { LinearTransition } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  NudgeSheet,
  PushPrompt,
  useCategoryNudges,
  useNudgeSheet,
} from "@/features/nudges";
import { AddTransactionButton } from "@/features/transactions/components/AddTransactionButton";
import { useReviewCount } from "@/features/review/api/review";
import { errorMessage } from "@/lib/api/errors";
import { useSession } from "@/lib/auth/session";
import { useCurrentPlan, usePlanCurrency } from "@/lib/plan/currentPlan";
import { useOnline } from "@/lib/query/online";
import {
  Button,
  EmptyState,
  FAB_CLEARANCE,
  Icon,
  SegmentedPill,
  Snackbar,
  SnackbarSlot,
  StatusBarFade,
  Text,
  layout,
  motion,
  space,
  useTheme,
} from "@/ui";

import { useBudget, useHasOpenAccount, useQuietAccounts } from "../api/budget";
import { useUndoRedo } from "../api/changes";
import { useTopPriorities } from "../api/targets";
import { AssignSheet } from "../components/AssignSheet";
import { CategoryGroupSection } from "../components/CategoryGroupSection";
import { CoverSheet, READY_TO_ASSIGN_SHORT } from "../components/CoverSheet";
import { FilterSheet } from "../components/FilterSheet";
import { MonthPickerSheet } from "../components/MonthPickerSheet";
import { AttentionBanner } from "../components/AttentionBanner";
import { OverspentSheet } from "../components/OverspentSheet";
import { PlanHeader } from "../components/PlanHeader";
import { PrioritiesSheet } from "../components/PrioritiesSheet";
import { SpotlightView } from "../components/SpotlightView";
import { ReadyToAssign } from "../components/ReadyToAssign";
import { alertsOf, attentionOf, rowsOf } from "../attention";
import { currentMonth, openMonths } from "../month";
import {
  selectMonth,
  useCategoryView,
  useCollapsedGroups,
  useFilterView,
  usePlanMode,
  usePlanView,
} from "../store";
import {
  FILTER_VIEWS,
  HIDDEN_GROUP_ID,
  hiddenGroup,
  planSections,
  viewCounts,
} from "../views";
import { dismissNotice, useUndoStack } from "../undo";

/** Which sheet of moving money is open. */
type Open =
  | { sheet: "assign" }
  | { sheet: "filter" }
  | { sheet: "priorities" }
  | { sheet: "overspent" }
  /** A category's id, or null for Ready to Assign below zero. */
  | { sheet: "cover"; categoryId: string | null }
  | null;

/**
 * The Plan tab (Figma "Home screen" 42:6292): Ready to Assign for a month,
 * and the plan's categories by group. `assign`, the moment a push's Assign
 * button was pressed, opens it on assigning.
 */
export function PlanScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const month = usePlanView((state) => state.month);
  const currency = usePlanCurrency();
  const plan = useCurrentPlan();
  const budget = useBudget(month);
  const hasAccount = useHasOpenAccount();
  const online = useOnline();
  const { isCollapsed, toggle } = useCollapsedGroups();
  const [view, setView] = useCategoryView();
  const [filter, setFilter] = useFilterView();
  const [mode, setMode] = usePlanMode();
  const spotlight = mode === "spotlight";
  // Spotlight's own data loads once it's shown.
  const priorities = useTopPriorities(spotlight);
  const planId = useSession((state) => state.planId) ?? "";
  const planNudges = useCategoryNudges({ planId: spotlight ? planId : "" });
  const nudgeSheet = useNudgeSheet();
  const openCategory = (id: string) =>
    router.push({ pathname: "/category/[id]", params: { id } });
  const [picking, setPicking] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [open, setOpenState] = useState<Open>(null);
  // A sheet's key changes as it opens, so it starts afresh, and stays while
  // it closes, so it can animate away.
  const [openings, setOpenings] = useState(0);
  const setOpen = (next: Open) => {
    if (next) setOpenings((n) => n + 1);
    setOpenState(next);
  };
  const router = useRouter();
  const notice = useUndoStack((state) => state.notice);
  const { undo, redo } = useUndoRedo();

  const today = currentMonth();
  const { first, last } = openMonths(plan.data?.created_at);
  // The month on show, once its own figures have arrived (not the previous
  // month's, kept on screen while it loads).
  const shown = budget.data?.month === month ? budget.data : undefined;
  const { assign } = useLocalSearchParams<{ assign?: string }>();
  const [assigned, setAssigned] = useState<string>();
  if (shown && assign !== assigned) {
    setAssigned(assign);
    if (assign) setOpen({ sheet: "assign" });
  }
  const groups = (budget.data?.groups ?? []).filter(
    (group) => !group.is_hidden,
  );
  const categories = useMemo(
    () =>
      groups.flatMap((group) => group.categories.filter((c) => !c.is_hidden)),
    [groups],
  );
  const quiet = useQuietAccounts();
  const toReview = useReviewCount();
  const attention = useMemo(
    () => (shown ? attentionOf(shown, quiet, toReview) : null),
    [shown, quiet, toReview],
  );
  const overspent = attention?.overspent ?? [];
  const alerts = attention ? alertsOf(attention) : [];
  const [alert] = alerts;
  // One quiet account opens it; several, the Accounts tab that lists them.
  const openQuiet = (accounts: { id: string }[]) =>
    accounts.length === 1
      ? router.push({
          pathname: "/account/[id]",
          params: { id: accounts[0]!.id },
        })
      : router.push("/accounts");
  const sections = useMemo(
    () => planSections(budget.data?.groups ?? [], filter),
    [budget.data, filter],
  );
  const counts = useMemo(
    () => viewCounts(budget.data?.groups ?? []),
    [budget.data],
  );
  const listed = sections.hidden.length
    ? [...sections.groups, hiddenGroup(sections.hidden)]
    : sections.groups;
  const filterLabel = FILTER_VIEWS.find((v) => v.id === filter)?.label ?? "";
  const covering =
    open?.sheet !== "cover"
      ? null
      : open.categoryId === null
        ? READY_TO_ASSIGN_SHORT
        : (categories.find((c) => c.id === open.categoryId) ?? null);

  return (
    <View
      style={[styles.screen, { backgroundColor: colors.background.screen }]}
    >
      <ScrollView
        // iOS insets the scroll view for the status bar and the native tab
        // bar; Android's native tabs pad the bottom, and the top is ours.
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[
          styles.content,
          {
            paddingTop:
              Platform.OS === "ios" ? space[4] : insets.top + space[4],
          },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.text.secondary}
            colors={[colors.accent.brand]}
            onRefresh={async () => {
              setRefreshing(true);
              await Promise.allSettled([budget.refetch(), plan.refetch()]);
              setRefreshing(false);
            }}
          />
        }
        testID="plan"
      >
        <View
          pointerEvents="none"
          style={[
            styles.wash,
            {
              experimental_backgroundImage: `linear-gradient(180deg, ${colors.gradient.headerWash[0]} ${WASH_OVERSCROLL}px, ${colors.gradient.headerWash[1]})`,
            },
          ]}
        />
        <PlanHeader
          view={view}
          onChangeView={setView}
          onAssign={() => setOpen({ sheet: "assign" })}
          onFilter={spotlight ? undefined : () => setOpen({ sheet: "filter" })}
        />
        <View style={styles.hero}>
          <ReadyToAssign
            amount={shown?.tbb ?? null}
            currency={currency}
            month={month}
            onPickMonth={() => setPicking(true)}
            onOpenMoves={() => router.push("/moves")}
          />
          {!online && (
            <View style={styles.offline} accessible>
              <Icon icon={WifiOff} size="xs" tone="secondary" />
              <Text variant="bodyMedium" tone="secondary">
                Offline. These are your last saved figures.
              </Text>
            </View>
          )}
          <SegmentedPill
            options={MODES}
            value={mode}
            onChange={setMode}
            accessibilityLabel="Show"
            testID="plan-mode"
            style={styles.mode}
          />
        </View>

        {spotlight ? (
          budget.data ? (
            <SpotlightView
              budget={budget.data}
              quiet={quiet}
              toReview={toReview}
              onReview={() => router.push("/review")}
              onOpenAccount={(id) =>
                router.push({ pathname: "/account/[id]", params: { id } })
              }
              priorityIds={priorities.data?.category_ids}
              nudges={planNudges.data ?? []}
              currency={currency}
              month={month}
              view={view}
              onOpenCategory={openCategory}
              onEditPriorities={() => setOpen({ sheet: "priorities" })}
              onCover={(categoryId) => setOpen({ sheet: "cover", categoryId })}
              onAssign={() => setOpen({ sheet: "assign" })}
              onShowSnoozed={() => {
                setFilter("snoozed");
                setMode("categories");
              }}
              onOpenNudge={nudgeSheet.open}
            />
          ) : (
            <ActivityIndicator
              accessibilityLabel="Loading your plan"
              color={colors.text.secondary}
              style={styles.loading}
            />
          )
        ) : null}

        {!spotlight && hasAccount === false ? (
          <EmptyState
            title="Start working with real numbers"
            body="Add the accounts you spend from. Their balances fund Ready to Assign."
            action={{
              label: "Add account",
              icon: Plus,
              onPress: () =>
                router.push({ pathname: "/accounts", params: { add: "1" } }),
            }}
          />
        ) : !spotlight && alert ? (
          <AttentionBanner
            alert={alert}
            more={alerts.slice(1).reduce((sum, a) => sum + rowsOf(a), 0)}
            currency={currency}
            onPress={() => {
              if (alert.kind === "review") {
                router.push("/review");
              } else if (alert.kind === "overAssigned") {
                setOpen({ sheet: "cover", categoryId: null });
              } else if (alert.kind === "underfunded") {
                setOpen({ sheet: "assign" });
              } else if (alert.kind === "quiet") {
                openQuiet(alert.accounts);
              } else if (overspent.length === 1) {
                setOpen({ sheet: "cover", categoryId: overspent[0]!.id });
              } else {
                setOpen({ sheet: "overspent" });
              }
            }}
            onMore={() => setMode("spotlight")}
          />
        ) : null}

        {!spotlight && filter !== "all" ? (
          <View style={styles.filtered}>
            <Text variant="titleSmall" style={styles.filteredLabel}>
              {filterLabel}
            </Text>
            <Button
              label="Show all"
              size="sm"
              variant="secondary"
              onPress={() => setFilter("all")}
              testID="filter-clear"
            />
          </View>
        ) : null}

        {spotlight ? null : budget.data &&
          filter !== "all" &&
          listed.length === 0 ? (
          <EmptyState
            title={`No ${filterLabel.toLowerCase()} categories`}
            body="Pick another view, or show them all."
            action={{ label: "Show all", onPress: () => setFilter("all") }}
          />
        ) : budget.data ? (
          listed.length > 0 ? (
            // Slides up, not jumps, when the overspent banner goes.
            <Animated.View
              layout={LinearTransition.duration(motion.duration.base)}
              style={styles.groups}
            >
              {listed.map((group) => (
                <CategoryGroupSection
                  key={group.id}
                  group={group}
                  currency={currency}
                  month={month}
                  // The Hidden group starts closed: the store holds it once opened.
                  collapsed={
                    isCollapsed(group.id) !== (group.id === HIDDEN_GROUP_ID)
                  }
                  onToggle={() => toggle(group.id)}
                  view={view}
                  onOpenCategory={openCategory}
                />
              ))}
            </Animated.View>
          ) : (
            <EmptyState
              title="No categories yet"
              body="Your plan's categories, and the money in each, show up here."
            />
          )
        ) : budget.isError ? (
          <EmptyState
            title="Your plan didn't load"
            body={errorMessage(budget.error)}
            action={{
              label: "Try again",
              onPress: () => void budget.refetch(),
            }}
          />
        ) : (
          <ActivityIndicator
            accessibilityLabel="Loading your plan"
            color={colors.text.secondary}
            style={styles.loading}
          />
        )}
      </ScrollView>
      <StatusBarFade color={colors.background.headerTop} />
      <MonthPickerSheet
        isPresented={picking}
        onDismiss={() => setPicking(false)}
        selected={month}
        today={today}
        first={first}
        last={last}
        onSelect={(picked) => {
          selectMonth(picked);
          setPicking(false);
        }}
      />
      <AssignSheet
        key={`assign-${openings}`}
        isPresented={open?.sheet === "assign"}
        onDismiss={() => setOpen(null)}
        month={month}
        currency={currency}
        categories={categories}
        readyToAssign={shown?.tbb ?? 0}
      />
      <PrioritiesSheet
        key={`priorities-${openings}`}
        isPresented={open?.sheet === "priorities"}
        onDismiss={() => setOpen(null)}
        groups={budget.data?.groups ?? []}
        chosen={priorities.data?.category_ids ?? []}
      />
      <FilterSheet
        key={`filter-${openings}`}
        isPresented={open?.sheet === "filter"}
        onDismiss={() => setOpen(null)}
        view={filter}
        counts={counts}
        onApply={setFilter}
      />
      <OverspentSheet
        isPresented={open?.sheet === "overspent"}
        onDismiss={() => setOpen(null)}
        categories={overspent}
        currency={currency}
        onChoose={(categoryId) => setOpen({ sheet: "cover", categoryId })}
      />
      <CoverSheet
        key={`cover-${openings}`}
        isPresented={open?.sheet === "cover"}
        onDismiss={() => setOpen(null)}
        month={month}
        currency={currency}
        covering={covering}
        categories={categories}
        readyToAssign={shown?.tbb ?? 0}
      />
      <NudgeSheet {...nudgeSheet.props} />
      <SnackbarSlot aboveFab>
        {notice ? (
          <Snackbar
            key={notice.key}
            message={notice.message}
            action={{
              label: notice.action === "undo" ? "Undo" : "Redo",
              onPress: notice.action === "undo" ? undo : redo,
            }}
            onHide={() => dismissNotice(notice.key)}
            testID="plan-snackbar"
          />
        ) : null}
      </SnackbarSlot>
      <AddTransactionButton />
      <PushPrompt />
    </View>
  );
}

const MODES = [
  { value: "categories", label: "Categories" },
  { value: "spotlight", label: "Spotlight" },
] as const;

// The design's wash covers the top 400 points; it starts above the content
// so pulling down past the top shows more of it, not a hard edge.
const WASH_HEIGHT = 400;
const WASH_OVERSCROLL = 400;

const styles = StyleSheet.create({
  screen: { flex: 1 },
  wash: {
    position: "absolute",
    top: -WASH_OVERSCROLL,
    left: 0,
    right: 0,
    height: WASH_HEIGHT + WASH_OVERSCROLL,
  },
  content: {
    paddingHorizontal: layout.screenPadding,
    paddingBottom: FAB_CLEARANCE,
    gap: layout.sectionGap,
  },
  groups: { gap: layout.sectionGap },
  filtered: { flexDirection: "row", alignItems: "center", gap: space[3] },
  filteredLabel: { flex: 1 },
  hero: { alignItems: "center", gap: space[3], paddingVertical: space[6] },
  offline: { flexDirection: "row", alignItems: "center", gap: space[1.5] },
  mode: { alignSelf: "stretch", marginTop: space[3] },
  loading: { marginTop: space[10] },
});
