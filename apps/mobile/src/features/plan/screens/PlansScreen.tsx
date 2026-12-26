import type { PlanSummary } from "@monimata/shared-types";
import { Plus } from "@untitledui/icons/Plus";
import { Stack, useRouter } from "expo-router";
import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";

import { errorMessage } from "@/lib/api/errors";
import { useSession } from "@/lib/auth/session";
import { currency, currencyLabel } from "@/lib/money/currencies";
import { usePlans } from "@/lib/plan/plans";
import {
  Button,
  EmptyState,
  ListGroup,
  ListRow,
  Text,
  layout,
  space,
  stackHeader,
  useTheme,
} from "@/ui";

import { openPlan } from "../switching";

/**
 * The user's plans, from the Plan's ⋯ menu and from Profile: the one that's
 * open is checked, tapping another opens it, and New plan starts one more.
 */
export function PlansScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const plans = usePlans();
  const planId = useSession((state) => state.planId);

  const open = (plan: PlanSummary) => {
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
                  subtitle={currencyLabel(currency(plan.currency))}
                  accessory={plan.id === planId ? "check" : undefined}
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
    </>
  );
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
