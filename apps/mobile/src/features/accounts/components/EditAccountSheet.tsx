// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Account, AccountType } from "@monimata/shared-types";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { errorMessage } from "@/lib/api/errors";
import {
  Button,
  ChipGroup,
  KeyboardScrollView,
  ListGroup,
  SettingRow,
  Sheet,
  Switch,
  Text,
  TextField,
  space,
} from "@/ui";

import { useAccountActions } from "../api/accounts";

const BANK_TYPES = [
  { value: "savings", label: "Savings" },
  { value: "current", label: "Current" },
] as const;

type Props = {
  isPresented: boolean;
  onDismiss: () => void;
  account: Account;
  onClose: () => void;
  onDelete: () => void;
};

/**
 * Edit account (Figma 151:41846): name, type, a note and whether it
 * counts in net worth; then Close and, for one added by mistake, Delete
 *. Give it a new `key` when it opens.
 */
export function EditAccountSheet({
  isPresented,
  onDismiss,
  account,
  onClose,
  onDelete,
}: Props) {
  const { update } = useAccountActions(account.id);
  const [name, setName] = useState(account.name);
  const [type, setType] = useState<AccountType>(account.account_type);
  const [note, setNote] = useState(account.note ?? "");
  const [counted, setCounted] = useState(!account.exclude_from_net_worth);
  const changed =
    name.trim() !== account.name ||
    type !== account.account_type ||
    note.trim() !== (account.note ?? "") ||
    counted === account.exclude_from_net_worth;

  const save = () =>
    update.mutate(
      {
        name: name.trim(),
        account_type: type,
        note: note.trim() || null,
        exclude_from_net_worth: !counted,
      },
      { onSuccess: onDismiss },
    );

  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      title="Edit account"
      footer={
        <Button
          label="Save"
          onPress={save}
          disabled={!changed || !name.trim()}
          loading={update.isPending}
          testID="edit-account-save"
        />
      }
      testID="edit-account"
    >
      <KeyboardScrollView contentContainerStyle={styles.body}>
        <TextField
          label="Name"
          value={name}
          onChangeText={setName}
          maxLength={60}
          testID="edit-account-name"
        />
        {account.account_type !== "cash" ? (
          <ChipGroup
            label="Account type"
            options={BANK_TYPES}
            value={type}
            onChange={setType}
            appearance="tint"
          />
        ) : null}
        <TextField
          label="Note"
          value={note}
          onChangeText={setNote}
          maxLength={200}
          multiline
          placeholder="Salary comes in here on the 25th"
          testID="edit-account-note"
        />
        <ListGroup>
          <SettingRow
            title="In net worth"
            description="Count this account in your net worth."
            control={
              <Switch
                value={counted}
                onValueChange={setCounted}
                accessibilityLabel="In net worth"
                testID="edit-account-net-worth"
              />
            }
          />
        </ListGroup>
        {update.isError ? (
          <Text tone="danger">{errorMessage(update.error)}</Text>
        ) : null}
        {account.closed_at ? null : (
          <View style={styles.ends}>
            <Button
              label="Close account"
              variant="secondary"
              onPress={onClose}
              testID="edit-account-close"
            />
            <Button
              label="Delete account"
              variant="danger"
              onPress={onDelete}
              testID="edit-account-delete"
            />
          </View>
        )}
      </KeyboardScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: space[4], paddingBottom: space[2] },
  ends: { gap: space[3], marginTop: space[2] },
});
