import type { Account, Transaction } from "@monimata/shared-types";
import { AlertCircle } from "@untitledui/icons/AlertCircle";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeIn, LinearTransition } from "react-native-reanimated";

import { useCategoryNames } from "@/features/plan";
import { errorMessage } from "@/lib/api/errors";
import { agoLabel, groupByDate } from "@/lib/time/day";
import {
  Amount,
  Button,
  Card,
  Divider,
  EmptyState,
  Icon,
  ListGroup,
  ListRow,
  Menu,
  SearchField,
  SegmentedPill,
  Text,
  layout,
  motion,
  radius,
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

  const header = (
    <Stack.Screen
      options={{
        ...stackHeader(colors, account?.name ?? ""),
        headerRight: account
          ? () => (
              <Menu
                accessibilityLabel={`${account.name} options`}
                sections={[
                  {
                    items: [
                      { id: "reconcile", title: "Reconcile" },
                      ...(account.alerts
                        ? [{ id: "alerts", title: "Set up alerts" }]
                        : []),
                      { id: "edit", title: "Edit account" },
                    ],
                  },
                ]}
                onSelect={(item) =>
                  item === "alerts"
                    ? router.push("/bank-alerts")
                    : setOpen(item as Open)
                }
                testID="account-menu"
              />
            )
          : undefined,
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
          onReconcile={() => setOpen("reconcile")}
        />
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
    </View>
  );
}

/** The balance, and what the bank last said it was. */
function BalanceCard({
  account,
  onReconcile,
}: {
  account: Account;
  onReconcile: () => void;
}) {
  const { colors } = useTheme();
  const diff = account.bank_difference ?? 0;
  const off = diff !== 0;
  return (
    <Card padded style={styles.balance} testID="account-balance">
      <View style={styles.figure}>
        <Amount
          amount={account.balance}
          currency={account.currency}
          variant="headlineSmall"
          tone={account.balance < 0 ? "danger" : "primary"}
        />
        <Text variant="bodyMedium" tone="secondary">
          {accountLine(account)}
          {account.account_number_last4
            ? ` · ••${account.account_number_last4}`
            : ""}
        </Text>
      </View>
      {account.note ? <Text>{account.note}</Text> : null}
      {account.bank_balance != null && account.bank_balance_at ? (
        <>
          <Divider />
          <ListRow
            title={`${account.institution} said`}
            subtitle={agoLabel(new Date(account.bank_balance_at))}
            trailing={
              <Amount
                amount={account.bank_balance}
                currency={account.currency}
                variant="bodyLarge"
              />
            }
          />
        </>
      ) : null}
      {off ? (
        <Animated.View
          entering={FadeIn.duration(motion.duration.base)}
          style={[styles.off, { backgroundColor: colors.status.warningTint }]}
          testID="account-off"
        >
          <Icon icon={AlertCircle} size="md" color={colors.text.warning} />
          <Text variant="bodyMedium" style={styles.flex}>
            MoniMata was{" "}
            <Amount
              amount={Math.abs(diff)}
              currency={account.currency}
              variant="bodyMedium"
            />{" "}
            {diff > 0 ? "under" : "over"} your bank’s balance then. An alert may
            be missing.
          </Text>
          <Button
            label="Reconcile"
            size="sm"
            variant="secondary"
            onPress={onReconcile}
          />
        </Animated.View>
      ) : null}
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
  const names = useCategoryNames();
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
      {list.isPending ? (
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
        <Animated.View
          layout={LinearTransition.duration(motion.duration.base)}
          style={styles.days}
        >
          {days.map((day) => (
            <View key={day.label} style={styles.day}>
              <Text variant="labelLarge" tone="secondary">
                {day.label}
              </Text>
              <ListGroup>
                {day.items.map((tx) => (
                  <ListRow
                    key={tx.id}
                    title={tx.display_name || tx.narration}
                    subtitle={kindOf(tx, names)}
                    trailing={
                      <Amount
                        amount={tx.amount}
                        currency={account.currency}
                        variant="bodyLarge"
                        tone="signed"
                        sign="always"
                      />
                    }
                    testID={`account-tx-${tx.id}`}
                  />
                ))}
              </ListGroup>
            </View>
          ))}
          {list.hasNextPage ? (
            <Button
              label="Show more"
              variant="secondary"
              loading={list.isFetchingNextPage}
              onPress={() => void list.fetchNextPage()}
              testID="account-more"
            />
          ) : null}
        </Animated.View>
      )}
    </View>
  );
}

/** A transaction's second line: where its money went or came from. */
export function kindOf(tx: Transaction, names: Map<string, string>): string {
  if (tx.transfer_id) return "Transfer";
  if (tx.is_split) return "Split";
  if (tx.category_id) return names.get(tx.category_id) ?? "Category";
  // Adjustments MoniMata records (reconciling, closing) and money in with no
  // category belong to Ready to Assign; money out waits for Review.
  return tx.amount > 0 || tx.source === "system"
    ? "Ready to Assign"
    : "To review";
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
  off: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    padding: space[3],
    borderRadius: radius.md,
  },
  section: { gap: space[3] },
  alerts: { flexDirection: "row", alignItems: "center", gap: space[3] },
  days: { gap: space[4] },
  day: { gap: space[2] },
});
