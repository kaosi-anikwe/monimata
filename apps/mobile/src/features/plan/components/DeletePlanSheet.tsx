// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Plan } from "@monimata/shared-types";
import { StyleSheet, View } from "react-native";

import { errorMessage } from "@/lib/api/errors";
import { Button, Sheet, Text, space } from "@/ui";

import { useDeletePlan, useExportPlan } from "../api/plan";

type Props = { isPresented: boolean; onDismiss: () => void; plan: Plan };

/**
 * What goes with a plan, before deleting it. There's no undo, so the export is
 * offered first. Give it a new `key` when it opens.
 */
export function DeletePlanSheet({ isPresented, onDismiss, plan }: Props) {
  const save = useExportPlan(plan);
  const remove = useDeletePlan(plan.id, onDismiss);
  const error = remove.error ?? save.error;
  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      title={`Delete “${plan.name}”?`}
      subtitle="This can't be undone."
      footer={
        <>
          <Button
            label="Export transactions first"
            variant="secondary"
            loading={save.isPending}
            onPress={() => save.mutate()}
            testID="delete-plan-export"
          />
          <Button
            label="Delete plan"
            variant="danger"
            loading={remove.isPending}
            onPress={() => remove.mutate()}
            testID="delete-plan-confirm"
          />
        </>
      }
      testID="delete-plan"
    >
      <View style={styles.body}>
        <Text>
          Its accounts, transactions, categories and targets are deleted
          {plan.member_count > 1 ? ", for everyone in it" : ""}.
        </Text>
        <Text>
          Your MoniMata account and subscription stay. If this is your only
          plan, you&apos;ll answer a few questions to set up a new one.
        </Text>
        {error ? (
          <Text tone="danger" accessibilityRole="alert">
            {errorMessage(error)}
          </Text>
        ) : null}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({ body: { gap: space[3] } });
