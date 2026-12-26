// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { BudgetCategory, BudgetGroup } from "@monimata/shared-types";
import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";

import { errorMessage } from "@/lib/api/errors";
import {
  Button,
  KeyboardScrollView,
  ChoiceMenu,
  OptionRow,
  SettingRow,
  Sheet,
  Switch,
  Text,
  TextField,
  space,
} from "@/ui";

import {
  needsMerge,
  useDeleteCategory,
  useSnooze,
  useUpdateCategory,
} from "../api/categories";
import { longMonthLabel, type Month } from "../month";
import { EmojiPicker } from "./EmojiPicker";

type Props = {
  isPresented: boolean;
  onDismiss: () => void;
  category: BudgetCategory | null;
  /** The group it's in now. */
  groupId: string | null;
  groups: BudgetGroup[];
  /** Every other category, any of which can take its money. */
  others: BudgetCategory[];
  month: Month;
};

type Step = "edit" | "delete" | "merge";

/**
 * Edit category: its name, emoji and group, snoozing its target this
 * month, hiding it, and deleting it, merging its money and transactions into
 * another category when it has any. Give it a new `key` when it opens.
 */
export function EditCategorySheet({
  isPresented,
  onDismiss,
  category,
  groupId,
  groups,
  others,
  month,
}: Props) {
  const update = useUpdateCategory();
  const snooze = useSnooze();
  const remove = useDeleteCategory();
  const [step, setStep] = useState<Step>("edit");
  const [name, setName] = useState(category?.name ?? "");
  const [emoji, setEmoji] = useState(category?.emoji ?? null);
  const [group, setGroup] = useState(groupId ?? "");
  const [into, setInto] = useState<string | null>(null);
  const [snoozed, setSnoozed] = useState(category?.snoozed === true);
  if (!category) return null;

  const trimmed = name.trim();
  const changed =
    trimmed !== category.name ||
    emoji !== (category.emoji ?? null) ||
    group !== groupId;
  const hasTarget = category.target_amount != null;
  const error = update.error ?? remove.error ?? snooze.error;

  if (step === "delete" || step === "merge") {
    const merging = step === "merge";
    return (
      <Sheet
        isPresented={isPresented}
        onDismiss={onDismiss}
        title={`Delete “${category.name}”?`}
        subtitle={
          merging
            ? `${category.name} has money or transactions. Pick the category that takes them; its figures add up as before.`
            : "This can't be undone."
        }
        size={merging ? "tall" : "fit"}
        footer={
          <View style={styles.footer}>
            {remove.error && !needsMerge(remove.error) ? (
              <Text variant="bodySmall" tone="danger">
                {errorMessage(remove.error)}
              </Text>
            ) : null}
            <Button
              label={merging ? "Merge and delete" : "Delete category"}
              variant="danger"
              disabled={merging && !into}
              loading={remove.isPending}
              onPress={() =>
                remove.mutate(
                  { id: category.id, mergeInto: into ?? undefined },
                  {
                    onSuccess: onDismiss,
                    onError: (e) => {
                      if (needsMerge(e)) setStep("merge");
                    },
                  },
                )
              }
              testID="delete-category-confirm"
            />
            <Button
              label="Cancel"
              variant="secondary"
              onPress={() => setStep("edit")}
            />
          </View>
        }
      >
        {merging ? (
          <ScrollView style={styles.scroll} contentContainerStyle={styles.list}>
            {others.map((c) => (
              <OptionRow
                key={c.id}
                label={c.name}
                emoji={c.emoji ?? undefined}
                selected={into === c.id}
                onPress={() => setInto(c.id)}
                testID={`merge-into-${c.id}`}
              />
            ))}
          </ScrollView>
        ) : null}
      </Sheet>
    );
  }

  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      title="Edit category"
      size="tall"
      footer={
        <View style={styles.footer}>
          {error && !needsMerge(error) ? (
            <Text variant="bodySmall" tone="danger">
              {errorMessage(error)}
            </Text>
          ) : null}
          <Button
            label="Save"
            disabled={!changed || !trimmed}
            loading={update.isPending}
            onPress={() =>
              update.mutate(
                {
                  id: category.id,
                  name: trimmed,
                  emoji,
                  group_id: group || undefined,
                },
                { onSuccess: onDismiss },
              )
            }
            testID="edit-category-save"
          />
        </View>
      }
    >
      <KeyboardScrollView
        style={styles.scroll}
        contentContainerStyle={styles.body}
      >
        <TextField
          label="Name"
          value={name}
          onChangeText={setName}
          maxLength={50}
          testID="edit-category-name"
        />
        <View style={styles.row}>
          <Text variant="bodyLarge">Group</Text>
          <ChoiceMenu
            value={group}
            options={groups.map((g) => ({ value: g.id, label: g.name }))}
            onChange={setGroup}
            accessibilityLabel="Group"
            testID="edit-category-group"
          />
        </View>
        {hasTarget ? (
          <SettingRow
            title="Snooze target this month"
            description={`Its target asks for nothing in ${longMonthLabel(month)}.`}
            control={
              <Switch
                value={snoozed}
                accessibilityLabel="Snooze target this month"
                disabled={snooze.isPending}
                onValueChange={(next) => {
                  setSnoozed(next);
                  snooze.mutate(
                    { id: category.id, month, snoozed: next },
                    { onError: () => setSnoozed(!next) },
                  );
                }}
                testID="edit-category-snooze"
              />
            }
          />
        ) : null}
        <Text variant="titleSmall">Emoji</Text>
        <EmojiPicker value={emoji} onChange={setEmoji} />
        <View style={styles.actions}>
          <Button
            label={category.is_hidden ? "Show category" : "Hide category"}
            variant="secondary"
            onPress={() =>
              update.mutate(
                { id: category.id, is_hidden: !category.is_hidden },
                { onSuccess: onDismiss },
              )
            }
            testID="edit-category-hide"
          />
          <Button
            label="Delete category"
            variant="danger"
            onPress={() => setStep("delete")}
            testID="edit-category-delete"
          />
        </View>
      </KeyboardScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  body: { gap: space[4], paddingBottom: space[4] },
  list: { gap: space[2], paddingBottom: space[4] },
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    columnGap: space[3],
  },
  actions: { gap: space[2] },
  footer: { gap: space[2] },
});
