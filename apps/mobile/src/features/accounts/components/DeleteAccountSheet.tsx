// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Account } from "@monimata/shared-types";

import { errorMessage } from "@/lib/api/errors";
import { Button, Sheet, Text } from "@/ui";

import { useAccountActions } from "../api/accounts";

type Props = {
  isPresented: boolean;
  onDismiss: () => void;
  account: Account;
  onDeleted: () => void;
};

/**
 * Deleting an account added by mistake: it goes with its
 * transactions, so the warning says how many and that past months change.
 */
export function DeleteAccountSheet({
  isPresented,
  onDismiss,
  account,
  onDeleted,
}: Props) {
  const { remove } = useAccountActions(account.id);
  const count = account.transaction_count ?? 0;
  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      title={`Delete ${account.name}?`}
      subtitle={
        count === 0
          ? "It has no transactions."
          : `Its ${count} ${count === 1 ? "transaction goes" : "transactions go"} too, and past months of your plan change. To keep its history, close it instead.`
      }
      footer={
        <Button
          label="Delete account"
          variant="danger"
          loading={remove.isPending}
          onPress={() =>
            remove.mutate(undefined, {
              onSuccess: () => {
                onDismiss();
                onDeleted();
              },
            })
          }
          testID="delete-account-confirm"
        />
      }
      testID="delete-account"
    >
      {remove.isError ? (
        <Text tone="danger">{errorMessage(remove.error)}</Text>
      ) : null}
    </Sheet>
  );
}
