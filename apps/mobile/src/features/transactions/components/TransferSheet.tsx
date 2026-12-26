// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type {
  Account,
  Transaction,
  TransactionDetail,
} from "@monimata/shared-types";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { errorMessage } from "@/lib/api/errors";
import { dayLabel } from "@/lib/time/day";
import { Amount, ListGroup, ListRow, Sheet, Text, space, useTheme } from "@/ui";

import { useTransactionActions } from "../api/transactions";
import { NEW_CASH } from "../entry";
import { AccountRows } from "./AccountPicker";

type Props = {
  isPresented: boolean;
  onDismiss: () => void;
  tx: TransactionDetail;
  accounts: readonly Account[];
};

/**
 * Marking a transaction as a Transfer: which account the money went to or
 * came from. MoniMata links the matching transaction there, or records it;
 * when several could be it, the user says which. Give it a new `key` for
 * each opening.
 */
export function TransferSheet({ isPresented, onDismiss, tx, accounts }: Props) {
  const { colors } = useTheme();
  const { findMatches, markTransfer } = useTransactionActions(tx.id);
  const [choice, setChoice] = useState<{
    account: Account;
    matches: Transaction[];
  } | null>(null);
  const out = tx.type === "debit";
  const others = accounts.filter((a) => !a.closed_at && a.id !== tx.account_id);

  const mark = (body: Parameters<typeof markTransfer.mutate>[0]) =>
    markTransfer.mutate(body, { onSuccess: onDismiss });

  const pick = (accountId: string) => {
    if (accountId === NEW_CASH) {
      mark({ account_id: null });
      return;
    }
    findMatches.mutate(accountId, {
      onSuccess: (matches) => {
        const account = others.find((a) => a.id === accountId);
        if (matches.length > 1 && account) setChoice({ account, matches });
        else mark({ account_id: accountId });
      },
    });
  };

  const failed = findMatches.error ?? markTransfer.error;
  const busy = findMatches.isPending || markTransfer.isPending;
  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      title={
        choice
          ? `Which one in ${choice.account.name}?`
          : out
            ? "Where did it go?"
            : "Where did it come from?"
      }
      subtitle={
        choice
          ? "More than one transaction there could be the other half."
          : "A transfer between your accounts isn't spending or income, so it has no category."
      }
      testID="transfer-sheet"
    >
      <View
        pointerEvents={busy ? "none" : "auto"}
        style={[styles.body, busy && styles.busy]}
      >
        {choice ? (
          <ListGroup>
            {choice.matches.map((match) => (
              <ListRow
                key={match.id}
                title={match.display_name || match.narration}
                subtitle={dayLabel(new Date(match.date))}
                trailing={
                  <Amount
                    amount={match.amount}
                    currency={choice.account.currency}
                    tone="signed"
                    sign="always"
                  />
                }
                onPress={() =>
                  mark({ account_id: choice.account.id, match_id: match.id })
                }
                testID={`transfer-match-${match.id}`}
              />
            ))}
            <ListRow
              title="None of these"
              subtitle={`Adds the other half to ${choice.account.name}`}
              onPress={() =>
                mark({ account_id: choice.account.id, record: true })
              }
              testID="transfer-match-none"
            />
          </ListGroup>
        ) : (
          <AccountRows accounts={others} onPick={pick} offerCash={out} />
        )}
        {!choice && !out && others.length === 0 ? (
          <Text tone="secondary">
            Add your other account first, then mark this as a transfer.
          </Text>
        ) : null}
      </View>
      {busy ? (
        <ActivityIndicator
          accessibilityLabel="Saving"
          color={colors.text.secondary}
        />
      ) : null}
      {failed ? (
        <Text tone="danger" accessibilityLiveRegion="polite">
          {errorMessage(failed)}
        </Text>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: space[1] },
  busy: { opacity: 0.5 },
});
