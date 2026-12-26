// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Stack, useRouter } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { errorMessage } from "@/lib/api/errors";
import {
  Button,
  ReorderList,
  SegmentedPill,
  Text,
  layout,
  space,
  useTheme,
  stackHeader,
} from "@/ui";

import { useBudget } from "../api/budget";
import { useSetOrder } from "../api/categories";
import {
  draftOf,
  layoutOf,
  moveCategory,
  moveGroup,
  type DraftGroup,
} from "../layout";
import { usePlanView } from "../store";

type Mode = "categories" | "groups";

const MODES = [
  { value: "categories", label: "Categories" },
  { value: "groups", label: "Groups" },
] as const;

/**
 * Reorder (Figma 112:29528): categories within their groups, or the
 * groups themselves, saved at once. Moving a category to another group is
 * in Edit category.
 */
export function ReorderScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const month = usePlanView((state) => state.month);
  const budget = useBudget(month);
  const save = useSetOrder();
  const [mode, setMode] = useState<Mode>("categories");
  const [draft, setDraft] = useState<DraftGroup[] | null>(null);
  const current = draft ?? (budget.data ? draftOf(budget.data.groups) : null);
  const shown = current?.filter((g) => !g.hidden) ?? [];

  return (
    <View
      style={[styles.screen, { backgroundColor: colors.background.screen }]}
    >
      <Stack.Screen options={stackHeader(colors, "Reorder")} />
      <SegmentedPill
        options={MODES}
        value={mode}
        onChange={setMode}
        accessibilityLabel="Reorder"
        style={styles.modes}
        testID="reorder-mode"
      />
      {current ? (
        <ReorderList
          sections={
            mode === "groups"
              ? [
                  {
                    id: "groups",
                    items: shown.map((g) => ({ id: g.id, label: g.name })),
                  },
                ]
              : shown.map((g) => ({
                  id: g.id,
                  title: g.name,
                  items: g.categories
                    .filter((c) => !c.hidden)
                    .map((c) => ({ id: c.id, label: c.name, emoji: c.emoji })),
                }))
          }
          onMove={(sectionId, from, to) =>
            setDraft(
              mode === "groups"
                ? moveGroup(current, from, to)
                : moveCategory(current, sectionId, from, to),
            )
          }
          testID="reorder-list"
        />
      ) : (
        <ActivityIndicator
          accessibilityLabel="Loading your plan"
          color={colors.text.secondary}
          style={styles.loading}
        />
      )}
      <View style={styles.footer}>
        {save.error ? (
          <Text variant="bodySmall" tone="danger">
            {errorMessage(save.error)}
          </Text>
        ) : null}
        <Button
          label="Save"
          disabled={!draft}
          loading={save.isPending}
          onPress={() => {
            if (!draft) return;
            save.mutate(layoutOf(draft), { onSuccess: () => router.back() });
          }}
          testID="reorder-save"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  modes: {
    marginHorizontal: layout.screenPadding,
    marginTop: space[2],
    marginBottom: space[2],
  },
  loading: { flex: 1 },
  footer: {
    gap: space[2],
    paddingHorizontal: layout.screenPadding,
    paddingTop: space[2],
    paddingBottom: space[8],
  },
});
