// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Account } from "@monimata/shared-types";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { errorMessage } from "@/lib/api/errors";
import { parseAmount } from "@/lib/money/format";
import { Amount, AmountField, Button, Sheet, Text, space } from "@/ui";

import { useAccountActions } from "../api/accounts";

type Props = {
  isPresented: boolean;
  onDismiss: () => void;
  account: Account;
};

/**
 * Reconcile (Figma 147:41361): "Is this your balance?" Yes records the
 * check; No takes the real figure and records the difference as an
 * adjustment, which moves Ready to Assign. Give it a new `key` when it opens.
 */
export function ReconcileSheet({ isPresented, onDismiss, account }: Props) {
  const { reconcile } = useAccountActions(account.id);
  const [adjusting, setAdjusting] = useState(false);
  const [text, setText] = useState("");
  const typed = text.trim() ? parseAmount(text, account.currency) : null;
  const where =
    account.account_type === "cash"
      ? "in your wallet"
      : `in your ${account.institution} app`;

  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      title={adjusting ? "What's the balance?" : "Is this your balance?"}
      subtitle={
        adjusting
          ? `Type the balance ${where}. MoniMata records the difference.`
          : `Check the balance ${where}.`
      }
      footer={
        adjusting ? (
          <Button
            label="Save balance"
            disabled={typed === null}
            loading={reconcile.isPending}
            onPress={() =>
              typed !== null &&
              reconcile.mutate(typed, { onSuccess: onDismiss })
            }
            testID="reconcile-save"
          />
        ) : (
          <View style={styles.actions}>
            <Button
              label="Yes, it matches"
              loading={reconcile.isPending}
              onPress={() =>
                reconcile.mutate(account.balance, { onSuccess: onDismiss })
              }
              testID="reconcile-yes"
            />
            <Button
              label="No, adjust it"
              variant="secondary"
              onPress={() => setAdjusting(true)}
              testID="reconcile-no"
            />
          </View>
        )
      }
      testID="reconcile"
    >
      {adjusting ? (
        <AmountField
          label="Balance"
          value={text}
          onChangeText={setText}
          autoFocus
          testID="reconcile-amount"
        />
      ) : (
        <Amount
          amount={account.balance}
          currency={account.currency}
          variant="headlineMedium"
          tone={account.balance < 0 ? "danger" : "positive"}
          style={styles.figure}
        />
      )}
      {reconcile.isError ? (
        <Text tone="danger">{errorMessage(reconcile.error)}</Text>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  actions: { gap: space[3] },
  figure: { textAlign: "center", paddingVertical: space[2] },
});
