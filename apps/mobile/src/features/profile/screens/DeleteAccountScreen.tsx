// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { PlanSummary } from "@monimata/shared-types";
import { useQuery } from "@tanstack/react-query";
import { Stack, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";

import { useExportPlan } from "@/features/plan";
import { apiQuery } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/errors";
import { subscriptionQuery } from "@/lib/auth/gateway";
import {
  signOut,
  useCurrentUser,
  useHasAccess,
  useSession,
} from "@/lib/auth/session";
import {
  Button,
  ChoiceMenu,
  ListGroup,
  ListRow,
  SettingRow,
  Text,
  layout,
  space,
  stackHeader,
  successFeedback,
  useTheme,
} from "@/ui";

import { useRequestDeletionCode } from "../api/profile";
import { DeletionCodeSheet } from "../components/DeletionCodeSheet";
import {
  LEAVING_REASONS,
  nextCharge,
  type ReasonChoice,
  type NextCharge,
} from "../leaving";

/**
 * Deleting the account, from Profile and from the paywall, since nobody should
 * have to pay to take their data out or to leave. What goes, what to do first,
 * and a code emailed to the user; then the same page says it's done, with the
 * phone already signed out and erased.
 */
export function DeleteAccountScreen() {
  const { colors } = useTheme();
  const deleted = useSession((state) => state.endedBecause === "deleted");
  // Read before the session ends, since it goes with it.
  const { data: subscription } = useQuery({
    ...subscriptionQuery,
    enabled: !deleted,
  });
  const [charging, setCharging] = useState<NextCharge | null>(null);
  const charge = nextCharge(subscription);
  return (
    <>
      <Stack.Screen
        options={{
          ...stackHeader(colors, deleted ? "" : "Delete account"),
          headerBackVisible: !deleted,
          gestureEnabled: !deleted,
        }}
      />
      {deleted ? (
        <Deleted charge={charging} />
      ) : (
        <Leaving
          charge={charge}
          onDeleted={() => {
            setCharging(charge);
            void signOut("deleted");
          }}
        />
      )}
    </>
  );
}

function Leaving({
  charge,
  onDeleted,
}: {
  charge: NextCharge | null;
  onDeleted: () => void;
}) {
  const { colors } = useTheme();
  const router = useRouter();
  const { data: me } = useCurrentUser();
  const hasAccess = useHasAccess();
  const planId = useSession((state) => state.planId);
  const plans = useQuery(apiQuery("/plans")).data ?? [];
  const shared = plans.some((plan) => plan.member_count > 1);
  const sharing = plans.filter(
    (plan) => plan.role === "owner" && plan.member_count > 1,
  );
  // Fresh start is on Plan settings, which needs a subscription.
  const canStartAgain =
    hasAccess &&
    plans.some((plan) => plan.id === planId && plan.role === "owner");
  const [reason, setReason] = useState<ReasonChoice>("unsaid");
  const request = useRequestDeletionCode();
  const [asking, setAsking] = useState(false);
  // Each opening is a new sheet, and it stays while it closes.
  const [openings, setOpenings] = useState(0);
  const email = me?.email ?? "your email";

  return (
    <>
      <ScrollView
        style={{ backgroundColor: colors.background.screen }}
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        testID="delete-account"
      >
        <View style={styles.text}>
          <Text variant="headlineSmall" accessibilityRole="header">
            Sorry to see you go
          </Text>
          <Text>
            Deleting your account erases your details and your plans, with their
            accounts, transactions, categories and targets. It happens at once
            and can&apos;t be undone.
          </Text>
          {shared ? (
            <Text>
              Plans you share stay with the others in them. You leave, and the
              accounts you added are closed.
            </Text>
          ) : null}
        </View>

        {plans.length > 0 || charge ? (
          <ListGroup title="Before you go">
            {plans.map((plan) => (
              <ExportRow key={plan.id} plan={plan} only={plans.length === 1} />
            ))}
            {sharing.map((plan) => (
              <ListRow
                key={plan.id}
                title={`Hand over “${plan.name}”`}
                subtitle="Or someone in it becomes its owner"
                accessory="chevron"
                onPress={() =>
                  router.push({
                    pathname: "/together",
                    params: { plan: plan.id },
                  })
                }
                testID={`delete-account-hand-over-${plan.id}`}
              />
            ))}
            {canStartAgain ? (
              <ListRow
                title="Fresh start instead"
                subtitle="Keep your categories and begin again"
                accessory="chevron"
                onPress={() => router.push("/plan-settings")}
                testID="delete-account-fresh-start"
              />
            ) : null}
            {charge ? <CancelRow charge={charge} /> : null}
          </ListGroup>
        ) : null}

        <ListGroup>
          <SettingRow
            title="Why are you leaving?"
            description="We only count the answers."
            control={
              <ChoiceMenu
                value={reason}
                options={LEAVING_REASONS}
                onChange={setReason}
                accessibilityLabel="Why are you leaving?"
                testID="delete-account-reason"
              />
            }
          />
        </ListGroup>

        <View style={styles.text}>
          <Text>
            To make sure it&apos;s you, we&apos;ll send a code to {email}.
          </Text>
          {request.isError ? (
            <Text tone="danger" accessibilityRole="alert">
              {errorMessage(request.error)}
            </Text>
          ) : null}
          <Button
            label="Send code"
            variant="danger"
            loading={request.isPending}
            onPress={() =>
              request.mutate(undefined, {
                onSuccess: () => {
                  setOpenings((n) => n + 1);
                  setAsking(true);
                },
              })
            }
            testID="delete-account-send"
          />
        </View>
      </ScrollView>
      <DeletionCodeSheet
        key={openings}
        isPresented={asking}
        onDismiss={() => setAsking(false)}
        email={email}
        reason={reason === "unsaid" ? null : reason}
        onDeleted={() => {
          successFeedback();
          setAsking(false);
          onDeleted();
        }}
      />
    </>
  );
}

function ExportRow({ plan, only }: { plan: PlanSummary; only: boolean }) {
  const { colors } = useTheme();
  const save = useExportPlan(plan);
  return (
    <ListRow
      title={only ? "Export transactions" : `Export “${plan.name}”`}
      subtitle={
        save.isError ? (
          <Text variant="bodyMedium" tone="danger" accessibilityRole="alert">
            {errorMessage(save.error)}
          </Text>
        ) : (
          "A spreadsheet (CSV) to keep"
        )
      }
      trailing={
        save.isPending ? (
          <ActivityIndicator
            accessibilityLabel="Exporting"
            color={colors.text.secondary}
          />
        ) : undefined
      }
      onPress={save.isPending ? undefined : () => save.mutate()}
      testID={`delete-account-export-${plan.id}`}
    />
  );
}

/** Deleting the account can't cancel a subscription: only the store can. */
function CancelRow({ charge }: { charge: NextCharge }) {
  return (
    <ListRow
      title="Cancel your subscription"
      subtitle={`Or ${charge.says}`}
      accessory="external"
      onPress={() => void WebBrowser.openBrowserAsync(charge.url)}
      testID="delete-account-cancel"
    />
  );
}

/** It's done, and what's left that only the user can stop. */
function Deleted({ charge }: { charge: NextCharge | null }) {
  const { colors } = useTheme();
  return (
    <ScrollView
      style={{ backgroundColor: colors.background.screen }}
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="automatic"
      testID="account-deleted"
    >
      <View style={styles.text}>
        <Text variant="headlineSmall" accessibilityRole="header">
          Your account is deleted
        </Text>
        <Text>
          Everything in it is gone from MoniMata and from this phone. Our
          backups are gone within 30 days.
        </Text>
        <Text>
          If you forward bank alerts from Gmail, delete that filter too: on a
          computer, open Settings, then Filters and Blocked Addresses.
        </Text>
      </View>
      {charge ? (
        <ListGroup>
          <CancelRow charge={charge} />
        </ListGroup>
      ) : null}
      <Button
        label="Done"
        // The root layout goes to Welcome, as after signing out.
        onPress={() => useSession.setState({ endedBecause: null })}
        testID="account-deleted-done"
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: layout.screenPadding,
    paddingTop: space[2],
    paddingBottom: space[10],
    gap: space[8],
  },
  text: { gap: space[3] },
});
