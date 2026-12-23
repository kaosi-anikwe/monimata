import type { TransactionPatchPayload } from "@monimata/shared-types";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { errorMessage } from "@/lib/api/errors";
import { EmptyState, layout, space, stackHeader, useTheme } from "@/ui";

import { useTransaction, useTransactionActions } from "../api/transactions";
import { TransactionForm, type Entry } from "../components/TransactionForm";
import { dayOf, momentOn } from "../describe";

/** Editing a transaction, from its detail: only what changed is sent. */
export function EditTransactionScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { id = "", split } = useLocalSearchParams<{
    id: string;
    split?: string;
  }>();
  const { data: tx, isError, error, refetch } = useTransaction(id);
  const { edit } = useTransactionActions(id);

  const save = (entry: Entry) => {
    if (!tx) return;
    const changes: TransactionPatchPayload = {};
    if (!tx.locked) {
      if (entry.amount !== Math.abs(tx.amount)) changes.amount = entry.amount;
      const type = entry.way === "in" ? "credit" : "debit";
      if (type !== tx.type) changes.type = type;
      if (entry.accountId !== tx.account_id) {
        changes.account_id = entry.accountId;
      }
      const was = new Date(tx.date);
      if (entry.day !== dayOf(was)) changes.date = momentOn(entry.day, was);
      if (tx.source === "manual" && entry.description !== tx.narration) {
        changes.narration = entry.description;
      }
    }
    if (entry.memo !== (tx.memo ?? "")) changes.memo = entry.memo || null;
    if (entry.splits) changes.splits = entry.splits;
    else if (
      !tx.transfer_id &&
      (entry.categoryId !== tx.category_id || tx.is_split)
    ) {
      changes.category_id = entry.categoryId;
    }
    if (Object.keys(changes).length === 0) router.back();
    else edit.mutate(changes, { onSuccess: () => router.back() });
  };

  return (
    <View
      style={[styles.screen, { backgroundColor: colors.background.screen }]}
    >
      <Stack.Screen options={stackHeader(colors, "Edit transaction")} />
      {tx ? (
        <TransactionForm
          tx={tx}
          splitting={split === "1"}
          onSave={save}
          saving={edit.isPending}
          error={edit.isError ? errorMessage(edit.error) : null}
        />
      ) : isError ? (
        <EmptyState
          title="This transaction didn't load"
          body={errorMessage(error)}
          action={{ label: "Try again", onPress: () => void refetch() }}
          framed={false}
          style={styles.empty}
        />
      ) : (
        <ActivityIndicator
          accessibilityLabel="Loading the transaction"
          color={colors.text.secondary}
          style={styles.empty}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  empty: { marginTop: space[12], marginHorizontal: layout.screenPadding },
});
