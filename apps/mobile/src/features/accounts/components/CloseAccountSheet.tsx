// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Account } from "@monimata/shared-types";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { errorMessage } from "@/lib/api/errors";
import { Amount, Button, OptionRow, Sheet, Text, space } from "@/ui";

import { useAccountActions, useAccounts } from "../api/accounts";

type Props = {
  isPresented: boolean;
  onDismiss: () => void;
  account: Account;
};

/**
 * Closing an account: what's left moves to another account as a
 * Transfer, or is recorded as leaving the plan. Its transactions stay.
 * Give it a new `key` when it opens.
 */
export function CloseAccountSheet({ isPresented, onDismiss, account }: Props) {
  const { close } = useAccountActions(account.id);
  const others = (useAccounts().data ?? []).filter(
    (a) => a.id !== account.id && !a.closed_at,
  );
  // Where what's left goes: an account's id, or "adjust".
  const [to, setTo] = useState<string | null>(others[0]?.id ?? "adjust");
  const left = account.balance;

  const run = () =>
    close.mutate(
      left === 0
        ? {}
        : to === "adjust"
          ? { adjust: true }
          : { to_account_id: to },
      { onSuccess: onDismiss },
    );

  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      title={`Close ${account.name}?`}
      subtitle="Its transactions stay in your plan and Reports. You can reopen it later."
      footer={
        <Button
          label="Close account"
          onPress={run}
          disabled={left !== 0 && to === null}
          loading={close.isPending}
          testID="close-account-confirm"
        />
      }
      testID="close-account"
    >
      {left !== 0 ? (
        <View style={styles.body}>
          <Text>
            It still holds{" "}
            <Amount
              amount={left}
              currency={account.currency}
              variant="bodyLarge"
            />
            . Where did it go?
          </Text>
          {others.map((other) => (
            <OptionRow
              key={other.id}
              label={`Moved to ${other.name}`}
              selected={to === other.id}
              onPress={() => setTo(other.id)}
              testID={`close-account-to-${other.id}`}
            />
          ))}
          <OptionRow
            label={left > 0 ? "Spent or gone" : "Paid off"}
            description="Recorded as an adjustment to Ready to Assign"
            selected={to === "adjust"}
            onPress={() => setTo("adjust")}
            testID="close-account-adjust"
          />
        </View>
      ) : null}
      {close.isError ? (
        <Text tone="danger">{errorMessage(close.error)}</Text>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: space[3] },
});
