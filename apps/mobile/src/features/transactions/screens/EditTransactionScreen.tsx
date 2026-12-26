// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type {
  TransactionEdited,
  TransactionPatchPayload,
} from "@monimata/shared-types";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { offerOthers } from "@/features/review/api/review";
import { errorMessage } from "@/lib/api/errors";
import { useSession } from "@/lib/auth/session";
import { EmptyState, layout, space, stackHeader, useTheme } from "@/ui";

import {
  usePlanAccounts,
  useTransaction,
  useTransactionActions,
} from "../api/transactions";
import { TransactionForm } from "../components/TransactionForm";
import { dayOf, isFromUser, momentOn, timeOf } from "../describe";
import type { Entry } from "../entry";
import { say } from "../notice";
import { misread, useReport } from "../report";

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
  const accounts = usePlanAccounts();
  const planId = useSession((state) => state.planId) ?? "";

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
      if (entry.day !== dayOf(was) || entry.time !== timeOf(was)) {
        changes.date = momentOn(entry.day, entry.time).toISOString();
      }
      if (isFromUser(tx) && entry.description !== tx.narration) {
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
    else
      edit.mutate(changes, { onSuccess: (edited) => saved(changes, edited) });
  };

  const saved = (
    changes: TransactionPatchPayload,
    edited: TransactionEdited,
  ) => {
    router.back();
    const details = tx ? misread(tx, changes) : [];
    const account = accounts.data?.find((a) => a.id === tx?.account_id);
    if (details.length === 0 || !account?.bank_slug) {
      if (changes.category_id) offerOthers(planId, edited);
      return;
    }
    const report = {
      bank: account.bank_slug,
      bankName: account.institution,
      details,
    };
    say("Changed. Did MoniMata misread the alert?", {
      label: "Report",
      run: () => useReport.setState({ report }),
    });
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
