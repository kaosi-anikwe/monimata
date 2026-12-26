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
} from "@/ui";

import { useCreateCategory } from "../api/categories";
import { EmojiPicker } from "./EmojiPicker";

type Props = {
  isPresented: boolean;
  onDismiss: () => void;
  groups: BudgetGroup[];
  /** Preselected: the group last used. */
  groupId: string | null;
  /** The group it was made in, to preselect next time. */
  onCreated: (groupId: string) => void;
};

/**
 * Create New Category (Figma 110:27910): its name, then its group and
 * emoji. Give it a new `key` when it opens.
 */
export function NewCategorySheet({
  isPresented,
  onDismiss,
  groups,
  groupId,
  onCreated,
}: Props) {
  const create = useCreateCategory();
  const [step, setStep] = useState<"name" | "place">("name");
  const [name, setName] = useState("");
  const [group, setGroup] = useState(groupId ?? groups[0]?.id ?? null);
  const [emoji, setEmoji] = useState<string | null>(null);
  const trimmed = name.trim();

  if (step === "name") {
    return (
      <Sheet
        isPresented={isPresented}
        onDismiss={onDismiss}
        title="Create New Category"
        subtitle="Organize your expenses your way"
        footer={
          <Button
            label="Continue"
            disabled={!trimmed}
            onPress={() => setStep("place")}
            testID="new-category-continue"
          />
        }
      >
        <TextField
          label="Category Name"
          value={name}
          onChangeText={setName}
          maxLength={50}
          autoFocus
          autoCapitalize="sentences"
          returnKeyType="next"
          onSubmitEditing={() => {
            if (trimmed) setStep("place");
          }}
          testID="new-category-name"
        />
      </Sheet>
    );
  }

  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      title={trimmed}
      subtitle="Pick its group and an emoji"
      size="tall"
      footer={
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
                  onSuccess: () => {
                    onCreated(group);
                    onDismiss();
                  },
                },
              );
            }}
            testID="new-category-save"
          />
        </View>
      }
    >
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
    </Sheet>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  place: { gap: space[3], paddingBottom: space[4] },
  groups: { gap: space[2] },
  footer: { gap: space[2] },
});
