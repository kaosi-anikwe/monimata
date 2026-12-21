import { WifiOff } from "@untitledui/icons/WifiOff";
import { useState } from "react";
import {
  ActivityIndicator,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { PushPrompt } from "@/features/nudges";
import { errorMessage } from "@/lib/api/errors";
import { useCurrentPlan, usePlanCurrency } from "@/lib/plan/currentPlan";
import { useOnline } from "@/lib/query/online";
import { EmptyState, Icon, Text, layout, space, useTheme } from "@/ui";

import { useBudget } from "../api/budget";
import { CategoryGroupSection } from "../components/CategoryGroupSection";
import { MonthPickerSheet } from "../components/MonthPickerSheet";
import { PlanHeader } from "../components/PlanHeader";
import { ReadyToAssign } from "../components/ReadyToAssign";
import { currentMonth, openMonths } from "../month";
import {
  selectMonth,
  useCategoryView,
  useCollapsedGroups,
  usePlanView,
} from "../store";

/**
 * The Plan tab (Figma "Home screen" 42:6292): Ready to Assign for a month,
 * and the plan's categories by group (Q79).
 */
export function PlanScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const month = usePlanView((state) => state.month);
  const currency = usePlanCurrency();
  const plan = useCurrentPlan();
  const budget = useBudget(month);
  const online = useOnline();
  const { isCollapsed, toggle } = useCollapsedGroups();
  const [view, setView] = useCategoryView();
  const [picking, setPicking] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const today = currentMonth();
  const { first, last } = openMonths(plan.data?.created_at);
  // The month on show, once its own figures have arrived (not the previous
  // month's, kept on screen while it loads).
  const shown = budget.data?.month === month ? budget.data : undefined;
  const groups = (budget.data?.groups ?? []).filter(
    (group) => !group.is_hidden,
  );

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
        <PlanHeader view={view} onChangeView={setView} />
        <View style={styles.hero}>
          <ReadyToAssign
            amount={shown?.tbb ?? null}
            currency={currency}
            month={month}
            onPickMonth={() => setPicking(true)}
          />
          {!online && (
            <View style={styles.offline} accessible>
              <Icon icon={WifiOff} size="xs" tone="secondary" />
              <Text variant="bodyMedium" tone="secondary">
                Offline. These are your last saved figures.
              </Text>
            </View>
          )}
        </View>

        {budget.data ? (
          groups.length > 0 ? (
            groups.map((group) => (
              <CategoryGroupSection
                key={group.id}
                group={group}
                currency={currency}
                collapsed={isCollapsed(group.id)}
                onToggle={() => toggle(group.id)}
                view={view}
              />
            ))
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
      <PushPrompt />
    </View>
  );
}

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
    paddingBottom: space[12],
    gap: layout.sectionGap,
  },
  hero: { alignItems: "center", gap: space[3], paddingVertical: space[6] },
  offline: { flexDirection: "row", alignItems: "center", gap: space[1.5] },
  loading: { marginTop: space[10] },
});
