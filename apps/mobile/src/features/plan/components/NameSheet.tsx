// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useState } from "react";

import { errorMessage } from "@/lib/api/errors";
import { Button, Sheet, TextField } from "@/ui";

type Props = {
  isPresented: boolean;
  onDismiss: () => void;
  title: string;
  subtitle?: string;
  label: string;
  initial?: string;
  saveLabel: string;
  /** Resolves once saved; a rejection shows under the field. */
  onSave: (name: string) => Promise<unknown>;
  testID?: string;
};

/**
 * One name to give: a new group, or a group's new name. Give it a new `key`
 * when it opens.
 */
export function NameSheet({
  isPresented,
  onDismiss,
  title,
  subtitle,
  label,
  initial = "",
  saveLabel,
  onSave,
  testID,
}: Props) {
  const [name, setName] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const trimmed = name.trim();

  const save = async () => {
    setSaving(true);
    setError(undefined);
    try {
      await onSave(trimmed);
      onDismiss();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      title={title}
      subtitle={subtitle}
      footer={
        <Button
          label={saveLabel}
          onPress={() => void save()}
          disabled={!trimmed || trimmed === initial}
          loading={saving}
          testID={testID ? `${testID}-save` : undefined}
        />
      }
    >
      <TextField
        label={label}
        value={name}
        onChangeText={setName}
        maxLength={50}
        autoFocus
        autoCapitalize="sentences"
        returnKeyType="done"
        onSubmitEditing={() => {
          if (trimmed && trimmed !== initial) void save();
        }}
        error={error}
        testID={testID ? `${testID}-name` : undefined}
      />
    </Sheet>
  );
}
