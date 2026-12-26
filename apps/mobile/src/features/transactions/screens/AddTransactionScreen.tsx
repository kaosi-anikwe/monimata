// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { TransactionDetail } from "@monimata/shared-types";
import { useQueryClient } from "@tanstack/react-query";
import * as Crypto from "expo-crypto";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { errorMessage } from "@/lib/api/errors";
import { useSession } from "@/lib/auth/session";
import { usePlanCurrency } from "@/lib/plan/currentPlan";
import {
  EmptyState,
  layout,
  space,
  headerActions,
  stackHeader,
  successFeedback,
  useTheme,
} from "@/ui";

import { addedMessage, categoryNow } from "../announce";
import { useAddTransaction, usePlanAccounts } from "../api/transactions";
import { TransactionForm } from "../components/TransactionForm";
import { momentOn } from "../describe";
import { NEW_CASH, type Entry } from "../entry";
import { lastAccount, rememberAccount } from "../lastAccount";
import { say, undoAdding } from "../notice";
import {
  changeWaiting,
  dropWaiting,
  shouldWait,
  useWaiting,
  wait,
  type Waiting,
} from "../waiting";

const momentOf = ({ day, time }: Entry) => momentOn(day, time).toISOString();

/**
 * Adding a transaction, from the + button. Without a connection it waits on
 * the phone instead, and `waiting` opens one that does, to change or delete.
 * `receipt=1` opens it on choosing a receipt.
 */
export function AddTransactionScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const planId = useSession((state) => state.planId) ?? "";
  const currency = usePlanCurrency();
  const params = useLocalSearchParams<{
    account?: string;
    category?: string;
    waiting?: string;
    receipt?: string;
  }>();
  const accounts = usePlanAccounts();
  const add = useAddTransaction();
  const [last] = useState(lastAccount);
  // The same for every try, so one that arrived unheard isn't added twice.
  const [id] = useState(() => Crypto.randomUUID());
  // As it was when the form opened: it isn't sent while the form is open.
  const [waiting] = useState(() =>
    useWaiting.getState().items.find((item) => item.id === params.waiting),
  );
  const held = waiting?.id ?? null;
  useEffect(() => {
    if (!held) return;
    useWaiting.setState({ held });
    return () => useWaiting.setState({ held: null });
  }, [held]);

  const open = (accounts.data ?? []).filter((a) => !a.closed_at);

  const added = async (tx: TransactionDetail, to?: string) => {
    successFeedback();
    rememberAccount(tx.account_id);
    router.back();
    const category = tx.category_id
      ? await categoryNow(queryClient, planId, tx.category_id)
      : null;
    say(
      (hidden) => addedMessage(tx, currency, hidden, { category, to }),
      undoAdding(planId, tx),
    );
  };

  const save = (entry: Entry) => {
    if (waiting) {
      const moved =
        entry.day !== waiting.entry.day || entry.time !== waiting.entry.time;
      changeWaiting(waiting.id, entry, moved ? momentOf(entry) : waiting.at);
      router.back();
      return;
    }
    const at = momentOf(entry);
    const to =
      entry.toAccountId === NEW_CASH
        ? "Cash"
        : open.find((a) => a.id === entry.toAccountId)?.name;
    add.mutate(
      { id, entry, at },
      {
        onSuccess: (tx) => void added(tx, to),
        onError: (error) => {
          if (!shouldWait(error)) return;
          wait({
            id,
            entry,
            at,
            planId,
            currency,
            replaces: [],
            tried: true,
            problem: null,
          });
          successFeedback();
          rememberAccount(entry.accountId);
          router.back();
          say("Waiting to send. It goes once you're back online.", {
            label: "Undo",
            run: () => dropWaiting(id),
          });
        },
      },
    );
  };

  const showKnown = (known: string) => {
    router.replace({ pathname: "/transaction/[id]", params: { id: known } });
    say("You already have this one.");
  };

  const remove = (item: Waiting) => {
    dropWaiting(item.id);
    router.back();
    say("Transaction deleted", { label: "Undo", run: () => wait(item) });
  };

  const failed = add.isError && !shouldWait(add.error) ? add.error : null;
  return (
    <View
      style={[styles.screen, { backgroundColor: colors.background.screen }]}
    >
      <Stack.Screen
        options={{
          ...stackHeader(
            colors,
            waiting ? "Edit transaction" : "Add transaction",
          ),
          ...headerActions(
            colors,
            waiting
              ? [
                  {
                    icon: "trash",
                    accessibilityLabel: "Delete transaction",
                    destructive: true,
                    onPress: () => remove(waiting),
                    testID: "waiting-delete",
                  },
                ]
              : [],
          ),
        }}
      />
      {accounts.data ? (
        open.length > 0 ? (
          <TransactionForm
            accountId={params.account ?? last}
            categoryId={params.category}
            onSave={save}
            waiting={waiting?.entry}
            fromReceipt={params.receipt === "1"}
            onKnown={showKnown}
            saving={add.isPending}
            error={
              failed
                ? errorMessage(failed)
                : waiting?.problem
                  ? `Couldn't send. ${waiting.problem}`
                  : null
            }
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
