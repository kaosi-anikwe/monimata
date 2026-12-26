// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { BudgetGroup } from "@monimata/shared-types";
import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";

import { errorMessage } from "@/lib/api/errors";
import { Badge, Button, OptionRow, Sheet, Text, space } from "@/ui";

import { useSetTopPriorities } from "../api/targets";

type Props = {
  isPresented: boolean;
  onDismiss: () => void;
  groups: readonly BudgetGroup[];
  /** The member's Top Priorities now. */
  chosen: readonly string[];
};

/**
 * Top priorities (Figma 115:35606): tick the categories that matter
 * most this month, by group. Give it a new `key` when it opens.
 */
export function PrioritiesSheet({
  isPresented,
  onDismiss,
  groups,
  chosen,
}: Props) {
  const save = useSetTopPriorities();
  const [picked, setPicked] = useState<string[]>(() => [...chosen]);
  const shown = groups
    .filter((g) => !g.is_hidden)
    .map((g) => ({
      ...g,
      categories: g.categories.filter((c) => !c.is_hidden),
    }))
    .filter((g) => g.categories.length > 0);
  const toggle = (id: string) =>
    setPicked((ids) =>
      ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id],
    );

  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      title="Top priorities"
      subtitle="The categories you never want to miss"
      size="tall"
      footer={
        <>
          {save.isError ? (
            <Text tone="danger" accessibilityLiveRegion="polite">
              {errorMessage(save.error)}
            </Text>
          ) : null}
          <Button
            label="Save"
            loading={save.isPending}
            onPress={() =>
              save.mutate({ category_ids: picked }, { onSuccess: onDismiss })
            }
            testID="priorities-save"
          />
        </>
      }
      testID="priorities-sheet"
    >
      <View style={styles.count}>
        <Badge
          label={`${picked.length} picked`}
          tone={picked.length ? "positive" : "neutral"}
        />
      </View>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.list}>
        {shown.map((group) => (
          <View key={group.id} style={styles.group}>
            <Text variant="titleSmall" accessibilityRole="header">
              {group.name}
            </Text>
            {group.categories.map((category) => (
              <OptionRow
                key={category.id}
                label={category.name}
                emoji={category.emoji ?? undefined}
                selected={picked.includes(category.id)}
                onPress={() => toggle(category.id)}
                testID={`priority-${category.id}`}
              />
            ))}
          </View>
        ))}
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  count: { flexDirection: "row", marginBottom: space[3] },
  scroll: { flex: 1 },
  list: { gap: space[5], paddingBottom: space[4] },
  group: { gap: space[2] },
});
