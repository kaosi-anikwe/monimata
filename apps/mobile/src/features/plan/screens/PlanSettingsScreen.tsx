// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Plan } from "@monimata/shared-types";
import { Stack, useRouter } from "expo-router";
import { useState, type ReactNode } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";

import { CurrencySheet } from "@/features/onboarding";
import { errorMessage } from "@/lib/api/errors";
import { currency, currencyLabel } from "@/lib/money/currencies";
import { useCurrentPlan } from "@/lib/plan/currentPlan";
import {
  EmptyState,
  ListGroup,
  ListRow,
  Text,
  layout,
  space,
  stackHeader,
  useTheme,
} from "@/ui";

import { useExportPlan, useUpdatePlan } from "../api/plan";
import { DeletePlanSheet } from "../components/DeletePlanSheet";
import { FreshStartSheet } from "../components/FreshStartSheet";
import { NameSheet } from "../components/NameSheet";

/**
 * Plan settings (Figma 183:47216), from the Plan's ⋯ menu: the plan's name and
 * currency, who shares it, exporting it, starting it again and deleting it.
 */
export function PlanSettingsScreen() {
  const { colors } = useTheme();
  const plan = useCurrentPlan();
  return (
    <>
      <Stack.Screen options={stackHeader(colors, "Plan settings")} />
      {plan.data ? (
        <Settings plan={plan.data} />
      ) : (
        <Page>
          {plan.isError ? (
            <EmptyState
              title="Your plan didn't load"
              body={errorMessage(plan.error)}
              action={{
                label: "Try again",
                onPress: () => void plan.refetch(),
              }}
            />
          ) : (
            <ActivityIndicator
              accessibilityLabel="Loading your plan"
              color={colors.text.secondary}
            />
          )}
        </Page>
      )}
    </>
  );
}

function Page({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <ScrollView
      style={{ backgroundColor: colors.background.screen }}
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="automatic"
      testID="plan-settings"
    >
      {children}
    </ScrollView>
  );
}

type Opened = "name" | "currency" | "freshStart" | "delete";

function Settings({ plan }: { plan: Plan }) {
  const { colors } = useTheme();
  const router = useRouter();
  const owner = plan.role === "owner";
  const update = useUpdatePlan(plan.id);
  const save = useExportPlan(plan);
  const [opened, setOpened] = useState<Opened | null>(null);
  // Each opening is a new sheet, and it stays while it closes.
  const [openings, setOpenings] = useState(0);
  const show = (sheet: Opened) => () => {
    setOpenings((n) => n + 1);
    setOpened(sheet);
  };
  const close = () => setOpened(null);
  const canChangeCurrency = owner && !plan.has_transactions;

  return (
    <>
      <Page>
        <View style={styles.section}>
          <ListGroup>
            <ListRow
              title="Name"
              subtitle={plan.name}
              accessory={owner ? "chevron" : undefined}
              onPress={owner ? show("name") : undefined}
              testID="plan-settings-name"
            />
            <ListRow
              title="Currency"
              subtitle={currencyLabel(currency(plan.currency))}
              accessory={canChangeCurrency ? "chevron" : undefined}
              onPress={canChangeCurrency ? show("currency") : undefined}
              testID="plan-settings-currency"
            />
            {plan.has_transactions ? (
              <ListRow
                title="Open a new plan for another currency"
                subtitle="The currency can't change once a plan has transactions."
                accessory="chevron"
                onPress={() =>
                  router.push({
                    pathname: "/new-plan",
                    params: { another: "1" },
                  })
                }
                testID="plan-settings-another"
              />
            ) : null}
          </ListGroup>
          {update.isError && "currency" in update.variables ? (
            <Text variant="bodyMedium" tone="danger" accessibilityRole="alert">
              {errorMessage(update.error)}
            </Text>
          ) : null}
        </View>

        <ListGroup>
          <ListRow
            title="MoniMata Together"
            subtitle={sharing(plan)}
            accessory="chevron"
            onPress={() => router.push("/together")}
            testID="plan-settings-together"
          />
        </ListGroup>

        <View style={styles.section}>
          <ListGroup>
            <ListRow
              title="Export transactions"
              subtitle="A spreadsheet (CSV) of this plan"
              trailing={
                save.isPending ? (
                  <ActivityIndicator
                    accessibilityLabel="Exporting"
                    color={colors.text.secondary}
                  />
                ) : undefined
              }
              onPress={save.isPending ? undefined : () => save.mutate()}
              testID="plan-settings-export"
            />
          </ListGroup>
          {save.isError ? (
            <Text variant="bodyMedium" tone="danger" accessibilityRole="alert">
              {errorMessage(save.error)}
            </Text>
          ) : null}
        </View>

        {owner ? (
          <ListGroup>
            <ListRow
              title="Fresh start"
              subtitle="Keep your categories and begin again from today's balances"
              accessory="chevron"
              onPress={show("freshStart")}
              testID="plan-settings-fresh-start"
            />
            <ListRow
              title="Delete plan"
              subtitle="Its accounts and transactions go with it"
              accessory="chevron"
              onPress={show("delete")}
              testID="plan-settings-delete"
            />
          </ListGroup>
        ) : null}
      </Page>

      <NameSheet
        key={`name-${openings}`}
        isPresented={opened === "name"}
        onDismiss={close}
        title="Plan name"
        label="Name"
        initial={plan.name}
        saveLabel="Save"
        onSave={(name) => update.mutateAsync({ name })}
        testID="plan-name"
      />
      <CurrencySheet
        isPresented={opened === "currency"}
        onDismiss={close}
        selected={plan.currency}
        onPick={(code) => {
          if (code !== plan.currency) update.mutate({ currency: code });
        }}
      />
      <FreshStartSheet
        key={`fresh-${openings}`}
        isPresented={opened === "freshStart"}
        onDismiss={close}
        plan={plan}
      />
      <DeletePlanSheet
        key={`delete-${openings}`}
        isPresented={opened === "delete"}
        onDismiss={close}
        plan={plan}
      />
    </>
  );
}

/** Who else is in the plan, or that there could be someone. */
function sharing(plan: Plan): string {
  if (plan.role === "member") return `Shared by ${plan.owner_name}`;
  const others = plan.member_count - 1;
  if (others === 0) return "Share this plan with a partner or family";
  return others === 1
    ? `Shared with ${plan.members.find((m) => m.role === "member")?.name ?? "one person"}`
    : `Shared with ${others} people`;
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: layout.screenPadding,
    paddingTop: space[2],
    paddingBottom: space[10],
    gap: space[6],
  },
  section: { gap: space[2.5] },
});
