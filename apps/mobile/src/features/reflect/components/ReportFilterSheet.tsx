// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";

import { useBudget } from "@/features/plan/api/budget";
import { currentMonth } from "@/features/plan/month";
import { usePlanAccounts } from "@/features/transactions/api/transactions";
import { Button, ChipGroup, Sheet, sheetScroll, space } from "@/ui";

import { EVERYTHING, NO_CATEGORY, isNarrowed, type Scope } from "../scope";

const NONE = "none";

type Props = {
  isPresented: boolean;
  onDismiss: () => void;
  /** The filter on now; the sheet starts there. */
  scope: Scope;
  onApply: (scope: Scope) => void;
};

/**
 * What a report counts: some categories, some accounts, or everything when
 * nothing is picked (Figma 183:46315). Give it a new `key` when it opens.
 */
export function ReportFilterSheet({
  isPresented,
  onDismiss,
  scope,
  onApply,
}: Props) {
  const groups = useBudget(currentMonth()).data?.groups ?? [];
  const accounts = usePlanAccounts().data ?? [];
  const [picked, setPicked] = useState(scope);

  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      title="Filter"
      size="tall"
      footer={
        <View style={styles.actions}>
          <Button
            label="Clear all"
            variant="secondary"
            disabled={!isNarrowed(picked)}
            onPress={() => setPicked(EVERYTHING)}
            style={styles.action}
            testID="filter-clear"
          />
          <Button
            label="Apply"
            onPress={() => {
              onApply(picked);
              onDismiss();
            }}
            style={styles.action}
            testID="filter-apply"
          />
        </View>
      }
      testID="report-filter"
    >
      <ScrollView
        style={[sheetScroll.view, styles.scroll]}
        contentContainerStyle={[sheetScroll.content, styles.body]}
      >
        {accounts.length > 1 ? (
          <ChipGroup
            multiple
            label="Accounts"
            appearance="tint"
            options={accounts.map((a) => ({
              value: a.id,
              label: a.name,
              testID: `filter-${a.id}`,
            }))}
            value={picked.accountIds}
            onChange={(accountIds) => setPicked({ ...picked, accountIds })}
          />
        ) : null}
        {groups.map((group) =>
          group.categories.length > 0 ? (
            <ChipGroup
              key={group.id}
              multiple
              label={group.name}
              appearance="tint"
              options={group.categories.map((c) => ({
                value: c.id,
                label: c.name,
                emoji: c.emoji ?? undefined,
                testID: `filter-${c.id}`,
              }))}
              value={picked.categoryIds}
              onChange={(categoryIds) => setPicked({ ...picked, categoryIds })}
            />
          ) : null,
        )}
        <ChipGroup
          multiple
          accessibilityLabel={NO_CATEGORY}
          appearance="tint"
          options={[{ value: NONE, label: NO_CATEGORY, testID: "filter-none" }]}
          value={picked.uncategorised ? [NONE] : []}
          onChange={(value) =>
            setPicked({ ...picked, uncategorised: value.length > 0 })
          }
        />
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  body: { gap: space[6], paddingBottom: space[4] },
  actions: { flexDirection: "row", gap: space[3] },
  action: { flex: 1 },
});
