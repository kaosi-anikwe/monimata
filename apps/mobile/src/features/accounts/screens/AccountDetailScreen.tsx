// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Account, Nudge } from "@monimata/shared-types";
import { AlertCircle } from "@untitledui/icons/AlertCircle";
import { CheckCircle } from "@untitledui/icons/CheckCircle";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";
import Animated, {
  FadeIn,
  FadeOut,
  LinearTransition,
} from "react-native-reanimated";

import { useCategoryLabels } from "@/features/plan";
import { SortHistoryPrompt } from "@/features/review";
import {
  useAddTransactionAction,
  TransactionSnackbar,
} from "@/features/transactions/components/AddTransactionButton";
import { TransactionRow } from "@/features/transactions/components/TransactionRow";
import { WaitingList } from "@/features/transactions/components/WaitingList";
import { errorMessage } from "@/lib/api/errors";
import { agoLabel, groupByDate } from "@/lib/time/day";
import {
  Amount,
  Button,
  Card,
  EmptyState,
  HideAmounts,
  Icon,
  LIST_GAP,
  ListSubheader,
  headerActions,
  SearchField,
  SegmentedPill,
  Snackbar,
  SnackbarSlot,
  Text,
  layout,
  motion,
  positionOf,
  space,
  stackHeader,
  useTheme,
} from "@/ui";

import {
  useAccount,
  useAccountActions,
  useAccountTransactions,
  type Direction,
} from "../api/accounts";
import { useStatementRead, useUploadStatement } from "../api/statements";
import { BankWord } from "../components/BankWord";
import { CloseAccountSheet } from "../components/CloseAccountSheet";
import { DeleteAccountSheet } from "../components/DeleteAccountSheet";
import { EditAccountSheet } from "../components/EditAccountSheet";
import { ReconcileSheet } from "../components/ReconcileSheet";
import { accountLine, alertLine } from "../describe";

const DIRECTIONS = [
  { value: "all", label: "All" },
  { value: "credit", label: "In" },
  { value: "debit", label: "Out" },
] as const;

type Open = "edit" | "reconcile" | "close" | "delete" | null;

/**
 * Account detail (Figma 146:40912): the balance, the bank's
 * last word on it, and the account's transactions by day.
 */
export function AccountDetailScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const { account, data, isError, error, refetch } = useAccount(id);
  const actions = useAccountActions(id);
  const [open, setOpenState] = useState<Open>(null);
  const [openings, setOpenings] = useState(0);
  const setOpen = (next: Open) => {
    if (next) setOpenings((n) => n + 1);
    setOpenState(next);
  };
  const add = useAddTransactionAction({
    accountId: account && !account.closed_at ? account.id : undefined,
  });
  const statement = useUploadStatement(id);
  const busy = statement.isSending || !!account?.statement_reading;
  const result = useStatementRead(account, statement);
  const [problem, setProblem] = useState<{ key: number; text: string }>();
  const uploadStatement = () => {
    setProblem(undefined);
    statement.pickAndSend().catch((e: unknown) => {
      setProblem({ key: Date.now(), text: errorMessage(e) });
    });
  };

  const header = (
    <Stack.Screen
      options={{
        ...stackHeader(colors, account?.name ?? ""),
        ...headerActions(
          colors,
          account
            ? [
                add,
                {
                  accessibilityLabel: `${account.name} options`,
                  sections: [
                    {
                      items: [
                        ...(account.reads_statements &&
                        !account.closed_at &&
                        !busy
                          ? [{ id: "statement", title: "Upload statement" }]
                          : []),
                        { id: "reconcile", title: "Reconcile" },
                        ...(account.alerts
                          ? [{ id: "alerts", title: "Set up alerts" }]
                          : []),
                        { id: "edit", title: "Edit account" },
                      ],
                    },
                  ],
                  onSelect: (item) => {
                    if (item === "alerts") router.push("/bank-alerts");
                    else if (item === "statement") uploadStatement();
                    else setOpen(item as Open);
                  },
                  testID: "account-menu",
                },
              ]
            : [],
        ),
      }}
    />
  );

  if (!account) {
    return (
      <View
        style={[styles.screen, { backgroundColor: colors.background.screen }]}
      >
        {header}
        {isError ? (
          <EmptyState
            title="This account didn't load"
            body={errorMessage(error)}
            action={{ label: "Try again", onPress: () => void refetch() }}
          />
        ) : data ? (
          <EmptyState
            title="This account is gone"
            body="It was deleted."
            action={{ label: "Back to Accounts", onPress: () => router.back() }}
          />
        ) : (
          <ActivityIndicator
            accessibilityLabel="Loading the account"
            color={colors.text.secondary}
            style={styles.loading}
          />
        )}
      </View>
    );
  }

  return (
    <View
      style={[styles.screen, { backgroundColor: colors.background.screen }]}
    >
      {header}
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        testID="account-detail"
      >
        {account.closed_at ? (
          <Card padded variant="filled" style={styles.closed}>
            <Text style={styles.flex}>This account is closed.</Text>
            <Button
              label="Reopen"
              size="sm"
              variant="secondary"
              loading={actions.reopen.isPending}
              onPress={() => actions.reopen.mutate()}
              testID="account-reopen"
            />
          </Card>
        ) : null}
        <BalanceCard
          account={account}
          sending={statement.isSending}
          result={result}
          onUploadStatement={uploadStatement}
          onReconcile={() => setOpen("reconcile")}
        />
        <SortHistoryPrompt accountId={account.id} />
        <Transactions account={account} />
      </ScrollView>

      <EditAccountSheet
        key={`edit-${openings}`}
        isPresented={open === "edit"}
        onDismiss={() => setOpen(null)}
        account={account}
        onClose={() => setOpen("close")}
        onDelete={() => setOpen("delete")}
      />
      <ReconcileSheet
        key={`reconcile-${openings}`}
        isPresented={open === "reconcile"}
        onDismiss={() => setOpen(null)}
        account={account}
      />
      <CloseAccountSheet
        key={`close-${openings}`}
        isPresented={open === "close"}
        onDismiss={() => setOpen(null)}
        account={account}
      />
      <DeleteAccountSheet
        key={`delete-${openings}`}
        isPresented={open === "delete"}
        onDismiss={() => setOpen(null)}
        account={account}
        onDeleted={() => router.back()}
      />
      <SnackbarSlot>
        {problem ? (
          <Snackbar
            key={problem.key}
            message={problem.text}
            onHide={() => setProblem(undefined)}
            duration={8000}
            testID="statement-problem"
          />
        ) : null}
      </SnackbarSlot>
      <TransactionSnackbar />
    </View>
  );
}

/** The balance, and what the bank last said it was. */
function BalanceCard({
  account,
  sending,
  result,
  onUploadStatement,
  onReconcile,
}: {
  account: Account;
  /** A statement is on its way to MoniMata. */
  sending: boolean;
  /** How the statement just read went. */
  result: Nudge | null;
  onUploadStatement: () => void;
  onReconcile: () => void;
}) {
  const { colors } = useTheme();
  const read = result?.trigger_type === "statement_processed";
  return (
    <Card padded style={styles.balance} testID="account-balance">
      <View style={styles.figure}>
        <View style={styles.amount}>
          <Amount
            amount={account.balance}
            currency={account.currency}
            variant="headlineSmall"
            tone={account.balance < 0 ? "danger" : "primary"}
            style={styles.shrink}
          />
          <HideAmounts />
        </View>
        <Text variant="bodyMedium" tone="secondary">
          {accountLine(account)}
          {account.account_number_last4
            ? ` · ••${account.account_number_last4}`
            : ""}
        </Text>
      </View>
      {sending || account.statement_reading ? (
        <Animated.View
          entering={FadeIn.duration(motion.duration.base)}
          exiting={FadeOut.duration(motion.duration.fast)}
          accessibilityLiveRegion="polite"
          style={styles.reading}
          testID="account-statement"
        >
          <ActivityIndicator size="small" color={colors.text.secondary} />
          <Text variant="bodyMedium" tone="secondary" style={styles.flex}>
            {sending ? "Sending your statement…" : "Reading your statement…"}
          </Text>
        </Animated.View>
      ) : result ? (
        <Animated.View
          entering={FadeIn.duration(motion.duration.base)}
          accessibilityLiveRegion="polite"
          style={styles.result}
          testID="account-statement-result"
        >
          <Icon
            icon={read ? CheckCircle : AlertCircle}
            size="md"
            tone={read ? "positive" : "warning"}
          />
          <Text variant="bodyMedium" style={styles.flex}>
            {result.message}
          </Text>
        </Animated.View>
      ) : null}
      {account.note ? <Text>{account.note}</Text> : null}
      <BankWord
        account={account}
        onUploadStatement={onUploadStatement}
        onReconcile={onReconcile}
      />
      {account.reconciled_at ? (
        <Text variant="bodySmall" tone="secondary">
          Checked against your bank {agoLabel(new Date(account.reconciled_at))}
        </Text>
      ) : null}
      <AlertStatusLine account={account} />
    </Card>
  );
}

/** How the account's forwarded alerts are doing, with a way to fix them. */
function AlertStatusLine({ account }: { account: Account }) {
  const router = useRouter();
  const line = alertLine(account);
  if (!line) return null;
  return (
    <View style={styles.alerts} testID="account-alerts">
      <Text
        variant="bodyMedium"
        tone={line.problem ? "warning" : "secondary"}
        style={styles.flex}
      >
        {line.text}
      </Text>
      {line.problem ? (
        <Button
          label={
            account.alerts?.state === "quiet"
              ? "Check forwarding"
              : "Set up alerts"
          }
          size="sm"
          variant="secondary"
          onPress={() => router.push("/bank-alerts")}
          testID="account-alerts-fix"
        />
      ) : null}
    </View>
  );
}

/** The account's transactions, searchable, by day. */
function Transactions({ account }: { account: Account }) {
  const { colors } = useTheme();
  const categories = useCategoryLabels();
  const [direction, setDirection] = useState<Direction>("all");
  const [search, setSearch] = useState("");
  const list = useAccountTransactions(account.id, direction, search);
  const items = useMemo(
    () => list.data?.pages.flatMap((p) => p.items) ?? [],
    [list.data],
  );
  const days = useMemo(() => groupByDate(items, (t) => t.date), [items]);

  return (
    <View style={styles.section}>
      <Text variant="titleMedium" accessibilityRole="header">
        Transactions
      </Text>
      <SearchField
        value={search}
        onChangeText={setSearch}
        placeholder="Search transactions"
        autoCorrect={false}
        testID="account-search"
      />
      <SegmentedPill
        options={DIRECTIONS}
        value={direction}
        onChange={setDirection}
        accessibilityLabel="Show"
        testID="account-direction"
      />
      {direction === "all" && !search.trim() ? (
        <WaitingList accountId={account.id} />
      ) : null}
      {list.isPending && list.fetchStatus === "paused" ? (
        <EmptyState
          title="Transactions didn't load"
          body="They'll load once you're back online."
          framed={false}
        />
      ) : list.isPending ? (
        <ActivityIndicator
          accessibilityLabel="Loading transactions"
          color={colors.text.secondary}
        />
      ) : list.isError ? (
        <EmptyState
          title="Transactions didn't load"
          body={errorMessage(list.error)}
          action={{ label: "Try again", onPress: () => void list.refetch() }}
        />
      ) : items.length === 0 ? (
        <EmptyState
          title={search.trim() ? "Nothing matches" : "No transactions yet"}
          body={
            search.trim()
              ? "Try other words, or show all."
              : "Transactions on this account show up here."
          }
          framed={false}
        />
      ) : (
        <Animated.View layout={LinearTransition.duration(motion.duration.base)}>
          {days.map((day) => (
            <View key={day.label} style={styles.day}>
              <ListSubheader>{day.label}</ListSubheader>
              {day.items.map((tx, i) => (
                <TransactionRow
                  key={tx.id}
                  tx={tx}
                  position={positionOf(i, day.items.length)}
                  currency={account.currency}
                  categories={categories}
                  testID={`account-tx-${tx.id}`}
                />
              ))}
            </View>
          ))}
          {list.hasNextPage ? (
            <Button
              label="Show more"
              variant="secondary"
              loading={list.isFetchingNextPage}
              onPress={() => void list.fetchNextPage()}
              style={styles.more}
              testID="account-more"
            />
          ) : null}
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    padding: layout.screenPadding,
    paddingBottom: space[12],
    gap: layout.sectionGap,
  },
  loading: { marginTop: space[10] },
  closed: { flexDirection: "row", alignItems: "center", gap: space[3] },
  flex: { flex: 1 },
  balance: { gap: space[3] },
  figure: { gap: space[1] },
  amount: { flexDirection: "row", alignItems: "center", gap: space[2] },
  shrink: { flexShrink: 1 },
  reading: { flexDirection: "row", alignItems: "center", gap: space[2] },
  result: { flexDirection: "row", gap: space[2] },
  section: { gap: space[3] },
  alerts: { flexDirection: "row", alignItems: "center", gap: space[3] },
  day: { gap: LIST_GAP },
  more: { marginTop: space[4] },
});
