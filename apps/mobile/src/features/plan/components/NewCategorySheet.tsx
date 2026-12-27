// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { BudgetGroup } from "@monimata/shared-types";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { errorMessage } from "@/lib/api/errors";
import {
  Button,
  KeyboardScrollView,
  OptionRow,
  Sheet,
  Text,
  TextField,
  space,
  type SheetProps,
} from "@/ui";

import { useCreateCategory } from "../api/categories";
import { EmojiPicker } from "./EmojiPicker";

const NAME_LENGTH = 50;

type Options = {
  groups: BudgetGroup[];
  /** Preselected: the group last used. */
  groupId: string | null;
  onCreated: (category: { id: string; groupId: string }) => void;
  /** Where Back leads, on a sheet that had something before this. */
  onBack?: () => void;
};

/**
 * Create New Category (Figma 110:27910): its name, then its group and emoji.
 * It's what a `Sheet` shows, so one that's already open can turn into it.
 */
export function useNewCategory({
  groups,
  groupId,
  onCreated,
  onBack,
}: Options): {
  /** Starts over, with this name. */
  start: (name: string) => void;
  sheet: Pick<
    SheetProps,
    "title" | "subtitle" | "size" | "children" | "footer"
  >;
} {
  const create = useCreateCategory();
  const [step, setStep] = useState<"name" | "place">("name");
  const [name, setName] = useState("");
  const [chosen, setGroup] = useState<string | null>(null);
  const [emoji, setEmoji] = useState<string | null>(null);
  const group = chosen ?? groupId ?? groups[0]?.id ?? null;
  const trimmed = name.trim();

  const start = (named: string) => {
    create.reset();
    setStep("name");
    setName(named.slice(0, NAME_LENGTH));
    setGroup(null);
    setEmoji(null);
  };
  const back = (to: () => void) => (
    <Button
      label="Back"
      variant="secondary"
      onPress={to}
      testID="new-category-back"
    />
  );

  if (step === "name") {
    return {
      start,
      sheet: {
        title: "Create New Category",
        subtitle: "Organize your expenses your way",
        size: "fit",
        footer: (
          <View style={styles.footer}>
            <Button
              label="Continue"
              disabled={!trimmed}
              onPress={() => setStep("place")}
              testID="new-category-continue"
            />
            {onBack ? back(onBack) : null}
          </View>
        ),
        children: (
          <TextField
            label="Category Name"
            value={name}
            onChangeText={setName}
            maxLength={NAME_LENGTH}
            autoFocus
            autoCapitalize="sentences"
            returnKeyType="next"
            onSubmitEditing={() => {
              if (trimmed) setStep("place");
            }}
            testID="new-category-name"
          />
        ),
      },
    };
  }

  return {
    start,
    sheet: {
      title: trimmed,
      subtitle: "Pick its group and an emoji",
      size: "tall",
      footer: (
        <View style={styles.footer}>
          {create.error ? (
            <Text variant="bodySmall" tone="danger">
              {errorMessage(create.error)}
            </Text>
          ) : null}
          <Button
            label="Create category"
            disabled={!group}
            loading={create.isPending}
            onPress={() => {
              if (!group) return;
              create.mutate(
                { group_id: group, name: trimmed, emoji },
                {
                  onSuccess: ({ id }) => onCreated({ id, groupId: group }),
                },
              );
            }}
            testID="new-category-save"
          />
          {onBack ? back(() => setStep("name")) : null}
        </View>
      ),
      children: (
        <KeyboardScrollView
          style={styles.scroll}
          contentContainerStyle={styles.place}
        >
          <Text variant="titleSmall">Group</Text>
          <View accessibilityRole="radiogroup" style={styles.groups}>
            {groups.map((g) => (
              <OptionRow
                key={g.id}
                label={g.name}
                selected={group === g.id}
                onPress={() => setGroup(g.id)}
                testID={`new-category-group-${g.id}`}
              />
            ))}
          </View>
          <Text variant="titleSmall">Emoji</Text>
          <EmojiPicker value={emoji} onChange={setEmoji} />
        </KeyboardScrollView>
      ),
    },
  };
}

type Props = {
  isPresented: boolean;
  onDismiss: () => void;
  groups: BudgetGroup[];
  /** Preselected: the group last used. */
  groupId: string | null;
  /** The group it was made in, to preselect next time. */
  onCreated: (groupId: string) => void;
};

/** A new category, on a sheet of its own. Give it a new `key` when it opens. */
export function NewCategorySheet({
  isPresented,
  onDismiss,
  groups,
  groupId,
  onCreated,
}: Props) {
  const { sheet } = useNewCategory({
    groups,
    groupId,
    onCreated: (category) => {
      onCreated(category.groupId);
      onDismiss();
    },
  });
  return <Sheet isPresented={isPresented} onDismiss={onDismiss} {...sheet} />;
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  place: { gap: space[3], paddingBottom: space[4] },
  groups: { gap: space[2] },
  footer: { gap: space[2] },
});
