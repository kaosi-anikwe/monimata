// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useState } from "react";
import { StyleSheet } from "react-native";

import { errorMessage } from "@/lib/api/errors";
import type { User } from "@/lib/auth/types";
import { Button, KeyboardScrollView, Sheet, TextField, space } from "@/ui";

import { useSaveName } from "../api/profile";

type Props = { isPresented: boolean; onDismiss: () => void; user: User };

/** The user's name. Give it a new `key` when it opens. */
export function NameSheet({ isPresented, onDismiss, user }: Props) {
  const save = useSaveName();
  const [first, setFirst] = useState(user.first_name ?? "");
  const [last, setLast] = useState(user.last_name ?? "");
  const name = { first_name: first.trim(), last_name: last.trim() };
  const changed =
    name.first_name !== (user.first_name ?? "") ||
    name.last_name !== (user.last_name ?? "");
  const ready = changed && name.first_name !== "";

  const submit = () => {
    if (ready && !save.isPending) save.mutate(name, { onSuccess: onDismiss });
  };

  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      title="Your name"
      footer={
        <Button
          label="Save"
          onPress={submit}
          disabled={!ready}
          loading={save.isPending}
          testID="name-save"
        />
      }
      testID="name-sheet"
    >
      <KeyboardScrollView contentContainerStyle={styles.body}>
        <TextField
          label="First name"
          value={first}
          onChangeText={setFirst}
          maxLength={100}
          autoCapitalize="words"
          autoComplete="given-name"
          textContentType="givenName"
          autoFocus
          returnKeyType="next"
          testID="name-first"
        />
        <TextField
          label="Last name"
          value={last}
          onChangeText={setLast}
          maxLength={100}
          autoCapitalize="words"
          autoComplete="family-name"
          textContentType="familyName"
          returnKeyType="done"
          onSubmitEditing={submit}
          error={save.isError ? errorMessage(save.error) : undefined}
          testID="name-last"
        />
      </KeyboardScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: space[4], paddingBottom: space[2] },
});
