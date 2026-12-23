import type { TransactionDetail } from "@monimata/shared-types";
import { useQueryClient } from "@tanstack/react-query";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { errorMessage } from "@/lib/api/errors";
import { useSession } from "@/lib/auth/session";
import { usePlanCurrency } from "@/lib/plan/currentPlan";
import {
  EmptyState,
  layout,
  space,
  stackHeader,
  successFeedback,
  useTheme,
} from "@/ui";

import { addedMessage, categoryNow } from "../announce";
import {
  useAddTransaction,
  useAddTransfer,
  usePlanAccounts,
} from "../api/transactions";
import { NEW_CASH } from "../components/AccountPicker";
import { TransactionForm, type Entry } from "../components/TransactionForm";
import { momentOn } from "../describe";
import { lastAccount, rememberAccount } from "../lastAccount";
import { say } from "../notice";

/** Adding a transaction, from the + button. */
export function AddTransactionScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const planId = useSession((state) => state.planId) ?? "";
  const currency = usePlanCurrency();
  const params = useLocalSearchParams<{
    account?: string;
    category?: string;
  }>();
  const accounts = usePlanAccounts();
  const add = useAddTransaction();
  const move = useAddTransfer();
  const [last] = useState(lastAccount);

  const open = (accounts.data ?? []).filter((a) => !a.closed_at);

  const done = async (tx: TransactionDetail, to?: string) => {
    successFeedback();
    rememberAccount(tx.account_id);
    router.back();
    const category = tx.category_id
      ? await categoryNow(queryClient, planId, tx.category_id)
      : null;
    say(addedMessage(tx, currency, { category, to }), tx);
  };

  const save = (entry: Entry) => {
    const date = momentOn(entry.day);
    if (entry.way === "transfer") {
      const toCash = entry.toAccountId === NEW_CASH;
      const to = toCash
        ? "Cash"
        : open.find((a) => a.id === entry.toAccountId)?.name;
      move.mutate(
        {
          from_account_id: entry.accountId,
          to_account_id: toCash ? null : entry.toAccountId,
          amount: entry.amount,
          date,
          memo: entry.memo || null,
        },
        { onSuccess: (tx) => void done(tx, to) },
      );
      return;
    }
    add.mutate(
      {
        account_id: entry.accountId,
        type: entry.way === "out" ? "debit" : "credit",
        amount: entry.amount,
        date,
        narration: entry.description,
        category_id: entry.categoryId,
        memo: entry.memo || null,
        splits: entry.splits,
      },
      { onSuccess: (tx) => void done(tx) },
    );
  };

  const failed = add.error ?? move.error;
  return (
    <View
      style={[styles.screen, { backgroundColor: colors.background.screen }]}
    >
      <Stack.Screen options={stackHeader(colors, "Add transaction")} />
      {accounts.data ? (
        open.length > 0 ? (
          <TransactionForm
            accountId={params.account ?? last}
            categoryId={params.category}
            onSave={save}
            saving={add.isPending || move.isPending}
            error={failed ? errorMessage(failed) : null}
          />
        ) : (
          <EmptyState
            title="Add an account first"
            body="Every transaction belongs to an account, even if it's just your cash."
            action={{
              label: "Add account",
              onPress: () =>
                router.dismissTo({
                  pathname: "/accounts",
                  params: { add: "1" },
                }),
            }}
            framed={false}
            style={styles.empty}
          />
        )
      ) : accounts.isError ? (
        <EmptyState
          title="Your accounts didn't load"
          body={errorMessage(accounts.error)}
          action={{
            label: "Try again",
            onPress: () => void accounts.refetch(),
          }}
          framed={false}
          style={styles.empty}
        />
      ) : (
        <ActivityIndicator
          accessibilityLabel="Loading your accounts"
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
