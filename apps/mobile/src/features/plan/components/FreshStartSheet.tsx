// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Plan } from "@monimata/shared-types";
import { StyleSheet, View } from "react-native";

import { useAccounts } from "@/features/accounts/api/accounts";
import { errorMessage } from "@/lib/api/errors";
import { Amount, Button, Sheet, Text, space } from "@/ui";

import { useExportPlan, useFreshStart } from "../api/plan";

type Props = { isPresented: boolean; onDismiss: () => void; plan: Plan };

/**
 * What a fresh start changes and what it keeps, before doing it. There's no
 * undo, so the export is offered first. Give it a new `key` when it opens.
 */
export function FreshStartSheet({ isPresented, onDismiss, plan }: Props) {
  const save = useExportPlan(plan);
  const start = useFreshStart(plan.id, onDismiss);
  const { data: accounts } = useAccounts();
  const held = accounts?.reduce((sum, a) => sum + a.balance, 0);
  const error = start.error ?? save.error;
  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      title="Start fresh from today?"
      subtitle="This can't be undone."
      footer={
        <>
          <Button
            label="Export transactions first"
            variant="secondary"
            loading={save.isPending}
            onPress={() => save.mutate()}
            testID="fresh-start-export"
          />
          <Button
            label="Start fresh"
            variant="danger"
            loading={start.isPending}
            onPress={() => start.mutate()}
            testID="fresh-start-confirm"
          />
        </>
      }
      testID="fresh-start"
    >
      <View style={styles.body}>
        <Text>
          Everything you&apos;ve assigned is cleared
          {held === undefined ? null : (
            <>
              , and Ready to Assign becomes{" "}
              <Amount
                amount={held}
                currency={plan.currency}
                variant="bodyMedium"
              />
              , what your accounts hold now
            </>
          )}
          .
        </Text>
        <Text>
          Your past transactions stay in Reflect, but stop counting in your plan
          and leave Review.
        </Text>
        <Text>Your accounts, categories, targets and repeats stay.</Text>
        {plan.member_count > 1 ? (
          <Text>It starts fresh for everyone in this plan.</Text>
        ) : null}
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
