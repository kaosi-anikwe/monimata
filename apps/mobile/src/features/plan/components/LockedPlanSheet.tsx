// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { PlanSummary } from "@monimata/shared-types";
import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";

import { errorMessage } from "@/lib/api/errors";
import { Button, Sheet, Text, space } from "@/ui";

import { useExportPlan } from "../api/plan";

type Props = {
  isPresented: boolean;
  onDismiss: () => void;
  plan: PlanSummary;
};

/**
 * Why a plan can't be opened, and what the user can do about it: subscribe if
 * it's theirs, and take its transactions out whoever's it is. Give it a new
 * `key` when it opens.
 */
export function LockedPlanSheet({ isPresented, onDismiss, plan }: Props) {
  const router = useRouter();
  const save = useExportPlan(plan);
  const owner = plan.role === "owner";
  const shared = plan.member_count > 1;
  const go = (to: () => void) => () => {
    onDismiss();
    to();
  };
  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      title={`“${plan.name}” is locked`}
      footer={
        <>
          {owner ? (
            <Button
              label="Subscribe"
              onPress={go(() =>
                router.push({
                  pathname: "/subscribe",
                  params: { plan: plan.id },
                }),
              )}
              testID="locked-subscribe"
            />
          ) : null}
          <Button
            label="Export transactions"
            variant={owner ? "secondary" : "primary"}
            loading={save.isPending}
            onPress={() => save.mutate()}
            testID="locked-export"
          />
          {shared ? (
            <Button
              label={owner ? "Hand it over" : "See who's in it"}
              variant="secondary"
              onPress={go(() =>
                router.push({
                  pathname: "/together",
                  params: { plan: plan.id },
                }),
              )}
              testID="locked-together"
            />
          ) : null}
        </>
      }
      testID="locked"
    >
      <View style={styles.body}>
        {owner ? (
          <Text>
            Your subscription has ended. Everything in this plan is as you left
            it, and opens again when you subscribe.
          </Text>
        ) : (
          <Text>
            {plan.owner_name}&apos;s subscription has ended, and it&apos;s what
            keeps this plan open. {plan.owner_name} can renew, or hand it over
            to someone in it with their own subscription.
          </Text>
        )}
        <Text>
          While it&apos;s locked, bank alerts aren&apos;t added to it. Once it
          opens again, a statement can fill in what&apos;s missing.
        </Text>
        {save.isError ? (
          <Text tone="danger" accessibilityRole="alert">
            {errorMessage(save.error)}
          </Text>
        ) : null}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({ body: { gap: space[3] } });
