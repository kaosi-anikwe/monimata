// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Account, TransactionDetail } from "@monimata/shared-types";

import { errorMessage } from "@/lib/api/errors";
import { Button, Sheet, Text } from "@/ui";

import { useTransactionActions } from "../api/transactions";

type Props = {
  isPresented: boolean;
  onDismiss: () => void;
  tx: TransactionDetail;
  account: Account | undefined;
  onDeleted: () => void;
};

/** Confirms deleting a transaction (Figma 127:40040), and says what follows. */
export function DeleteTransactionSheet({
  isPresented,
  onDismiss,
  tx,
  account,
  onDeleted,
}: Props) {
  const { remove } = useTransactionActions(tx.id);
  const lines = ["Your balance and plan change to match."];
  if (tx.other_half) {
    lines.push(
      tx.other_half.recorded_half
        ? "The other half of the transfer goes too."
        : "The other half of the transfer stays, as an ordinary transaction.",
    );
  }
  // MoniMata keeps nothing about a deleted transaction, so a statement that
  // lists it adds it again.
  if (account?.reads_statements) {
    lines.push("If it's on your next statement, it will come back.");
  }
  const repeats = !!tx.repeat && !tx.repeat.only_one;
  if (tx.repeat) {
    lines.push(
      repeats
        ? "It's one of a repeat, so the next ones still come unless you stop them too."
        : "It stops repeating too.",
    );
  }
  const go = (stopRepeat: boolean) =>
    remove.mutate(stopRepeat, {
      onSuccess: () => {
        onDismiss();
        onDeleted();
      },
    });
  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      title="Delete this transaction?"
      subtitle={lines.join(" ")}
      footer={
        <>
          <Button
            label="Delete transaction"
            variant="danger"
            loading={remove.isPending && !(repeats && remove.variables)}
            disabled={remove.isPending}
            onPress={() => go(!!tx.repeat && !repeats)}
            testID="delete-transaction-confirm"
          />
          {repeats ? (
            <Button
              label="Delete and stop repeating"
              variant="secondary"
              loading={remove.isPending && remove.variables}
              disabled={remove.isPending}
              onPress={() => go(true)}
              testID="delete-transaction-stop"
            />
          ) : null}
        </>
      }
      testID="delete-transaction"
    >
      {remove.isError ? (
        <Text tone="danger">{errorMessage(remove.error)}</Text>
      ) : null}
    </Sheet>
  );
}
