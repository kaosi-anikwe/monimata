// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { HeldAlertGroup } from "@monimata/shared-types";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { errorMessage } from "@/lib/api/errors";
import { Button, OptionRow, Sheet, Text, space } from "@/ui";

import { useAssignHeld, useForgetHeld } from "../api/alerts";
import { choiceName, heldTitle } from "../describe";

type Props = {
  group: HeldAlertGroup | null;
  isPresented: boolean;
  onDismiss: () => void;
  /** An account the user hasn't added: open Add account for it. */
  onAdd: (group: HeldAlertGroup) => void;
  /** A closed account: open it, to reopen it. */
  onOpenAccount: (accountId: string) => void;
};

/**
 * Alerts waiting for an account, and the way to place them: add the account,
 * pick which of two it is, or reopen the closed one. Or forget them.
 */
export function HeldAlertSheet({
  group,
  isPresented,
  onDismiss,
  onAdd,
  onOpenAccount,
}: Props) {
  const assign = useAssignHeld();
  const forget = useForgetHeld();
  const [picked, setPicked] = useState<string | null>(null);
  if (!group) return null;

  const count = `${group.count} ${group.count === 1 ? "alert" : "alerts"}`;
  const body =
    group.reason === "unknown"
      ? `${count} from an account that isn't in MoniMata yet. Add it and they come in.`
      : group.reason === "ambiguous"
        ? `${count} that could belong to more than one account. Which is it?`
        : `${count} for an account you closed. Reopen it and they come in.`;

  const primary =
    group.reason === "unknown" ? (
      <Button
        label="Add this account"
        onPress={() => onAdd(group)}
        testID="held-add"
      />
    ) : group.reason === "ambiguous" ? (
      <Button
        label="Put them there"
        disabled={!picked}
        loading={assign.isPending}
        onPress={() =>
          picked &&
          assign.mutate(
            { key: group.key, accountId: picked },
            { onSuccess: onDismiss },
          )
        }
        testID="held-assign"
      />
    ) : (
      <Button
        label="Open the account"
        onPress={() => {
          const account = group.accounts?.[0];
          if (account) onOpenAccount(account.id);
        }}
        testID="held-open"
      />
    );

  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      title={heldTitle(group)}
      subtitle={body}
      footer={
        <View style={styles.actions}>
          {primary}
          <Button
            label="Forget these alerts"
            variant="secondary"
            onPress={() => forget.mutate(group, { onSuccess: onDismiss })}
            testID="held-forget"
          />
        </View>
      }
      testID="held-sheet"
    >
      {group.reason === "ambiguous" ? (
        <View style={styles.choices}>
          {(group.accounts ?? []).map((account) => (
            <OptionRow
              key={account.id}
              label={choiceName(account)}
              selected={picked === account.id}
              onPress={() => setPicked(account.id)}
              testID={`held-pick-${account.id}`}
            />
          ))}
        </View>
      ) : null}
      {assign.isError ? (
        <Text tone="danger">{errorMessage(assign.error)}</Text>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  actions: { gap: space[3] },
  choices: { gap: space[2] },
});
