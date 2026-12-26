// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { PlanSummary } from "@monimata/shared-types";
import { Lock01 } from "@untitledui/icons/Lock01";
import { Plus } from "@untitledui/icons/Plus";
import { Stack, useRouter } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";

import { errorMessage } from "@/lib/api/errors";
import { useSession } from "@/lib/auth/session";
import { currency, currencyLabel } from "@/lib/money/currencies";
import { usePlans } from "@/lib/plan/plans";
import {
  Button,
  EmptyState,
  Icon,
  ListGroup,
  ListRow,
  Text,
  layout,
  space,
  stackHeader,
  useTheme,
} from "@/ui";

import { LockedPlanSheet } from "../components/LockedPlanSheet";
import { openPlan } from "../switching";

/**
 * The user's plans, from the Plan's ⋯ menu and from Profile: the one that's
 * open is checked, tapping another opens it, and New plan starts one more. A
 * locked one says why instead. When the only one is locked, the app stops here.
 */
export function PlansScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const plans = usePlans();
  const planId = useSession((state) => state.planId);
  const [locked, setLocked] = useState<PlanSummary | null>(null);
  const [explaining, setExplaining] = useState(false);
  // Each opening is a new sheet, and it stays while it closes.
  const [openings, setOpenings] = useState(0);

  const open = (plan: PlanSummary) => {
    if (plan.is_locked) {
      setOpenings((n) => n + 1);
      setLocked(plan);
      setExplaining(true);
      return;
    }
    openPlan(plan.id);
    router.dismissTo("/");
  };

  return (
    <>
      <Stack.Screen options={stackHeader(colors, "Plans")} />
      <ScrollView
        style={{ backgroundColor: colors.background.screen }}
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        testID="plans"
      >
        {plans.data ? (
          <>
            <ListGroup>
              {plans.data.map((plan) => (
                <ListRow
                  key={plan.id}
                  title={plan.name}
                  subtitle={about(plan)}
                  accessory={
                    plan.id === planId && !plan.is_locked ? "check" : undefined
                  }
                  trailing={
                    plan.is_locked ? (
                      <Icon icon={Lock01} color={colors.text.secondary} />
                    ) : undefined
                  }
                  onPress={() => open(plan)}
                  testID={`plan-${plan.id}`}
                />
              ))}
            </ListGroup>
            <View style={styles.more}>
              <Text variant="bodyMedium" tone="secondary">
                Each plan has its own accounts, categories and currency.
              </Text>
              <Button
                label="New plan"
                icon={Plus}
                variant="secondary"
                onPress={() => router.push("/new-plan")}
                testID="plans-new"
              />
            </View>
          </>
        ) : plans.isError ? (
          <EmptyState
            title="Your plans didn't load"
            body={errorMessage(plans.error)}
            action={{
              label: "Try again",
              onPress: () => void plans.refetch(),
            }}
          />
        ) : (
          <ActivityIndicator
            accessibilityLabel="Loading your plans"
            color={colors.text.secondary}
          />
        )}
      </ScrollView>
      {locked ? (
        <LockedPlanSheet
          key={openings}
          isPresented={explaining}
          onDismiss={() => setExplaining(false)}
          plan={locked}
        />
      ) : null}
    </>
  );
}

/** Its currency, or whose it is, and whether it opens. */
function about(plan: PlanSummary): string {
  const mine = plan.role === "owner";
  if (plan.is_locked) {
    return `Locked: ${mine ? "your" : `${plan.owner_name}'s`} subscription has ended`;
  }
  return mine
    ? currencyLabel(currency(plan.currency))
    : `Shared by ${plan.owner_name}`;
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: layout.screenPadding,
    paddingTop: space[2],
    paddingBottom: space[10],
    gap: space[6],
  },
  more: { gap: space[4] },
});
