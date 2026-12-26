// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { BudgetGroup } from "@monimata/shared-types";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { errorMessage } from "@/lib/api/errors";
import { Button, OptionRow, Sheet, Text, space } from "@/ui";

import { useDeleteGroup } from "../api/categories";

type Props = {
  isPresented: boolean;
  onDismiss: () => void;
  group: BudgetGroup | null;
  /** The plan's other groups, any of which can take its categories. */
  others: BudgetGroup[];
};

/**
 * Delete a group. One with categories moves them to another group
 * first, so none is lost. Give it a new `key` when it opens.
 */
export function DeleteGroupSheet({
  isPresented,
  onDismiss,
  group,
  others,
}: Props) {
  const remove = useDeleteGroup();
  const [into, setInto] = useState<string | null>(others[0]?.id ?? null);
  const count = group?.categories.length ?? 0;
  const moving = count > 0;
  const blocked = moving && !into;

  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      title={`Delete “${group?.name ?? ""}”?`}
      subtitle={
        moving
          ? `Its ${count} ${count === 1 ? "category moves" : "categories move"} to the group you pick, with their money and transactions.`
          : "It has no categories."
      }
      footer={
        <View style={styles.footer}>
          {remove.error ? (
            <Text variant="bodySmall" tone="danger">
              {errorMessage(remove.error)}
            </Text>
          ) : null}
          <Button
            label="Delete group"
            variant="danger"
            disabled={blocked}
            loading={remove.isPending}
            onPress={() => {
              if (!group) return;
              remove.mutate(
                {
                  id: group.id,
                  moveTo: moving ? (into ?? undefined) : undefined,
                },
                { onSuccess: onDismiss },
              );
            }}
            testID="delete-group-confirm"
          />
        </View>
      }
    >
      {moving ? (
        others.length > 0 ? (
          <View accessibilityRole="radiogroup" style={styles.list}>
            {others.map((g) => (
              <OptionRow
                key={g.id}
                label={g.name}
                selected={into === g.id}
                onPress={() => setInto(g.id)}
                testID={`delete-group-into-${g.id}`}
              />
            ))}
          </View>
        ) : (
          <Text variant="bodyMedium" tone="secondary">
            Make another group first: its categories need somewhere to go.
          </Text>
        )
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  list: { gap: space[2] },
  footer: { gap: space[2] },
});
