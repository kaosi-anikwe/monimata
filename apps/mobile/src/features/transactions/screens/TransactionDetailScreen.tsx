// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Account, TransactionDetail } from "@monimata/shared-types";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useEffectEvent, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import {
  NudgeRow,
  NudgeSheet,
  useNudgeSheet,
  useTransactionNudges,
} from "@/features/nudges";
import { useCategoryNames } from "@/features/plan";
import { offerOthers, useConfirm } from "@/features/review/api/review";
import { errorMessage } from "@/lib/api/errors";
import { useSession } from "@/lib/auth/session";
import { useCurrentPlan, usePlanCurrency } from "@/lib/plan/currentPlan";
import { dayLabel, timeLabel } from "@/lib/time/day";
import {
  LIST_GAP,
  positionOf,
  Amount,
  Button,
  Card,
  EmptyState,
  KeyboardScrollView,
  ListGroup,
  ListRow,
  headerActions,
  SelectField,
  Text,
  TextField,
  layout,
  motion,
  selectionFeedback,
  space,
  stackHeader,
  useTheme,
  type MenuItem,
} from "@/ui";

import {
  usePlanAccounts,
  useTransaction,
  useTransactionActions,
} from "../api/transactions";
import { TransactionSnackbar } from "../components/AddTransactionButton";
import { CategoryPicker } from "../components/CategoryPicker";
import { DeleteTransactionSheet } from "../components/DeleteTransactionSheet";
import { RepeatSheet } from "../components/RepeatSheet";
import { canEdit } from "../components/TransactionForm";
import { TransferSheet } from "../components/TransferSheet";
import { dayOf, isOurs, sourceLine, whoDidIt } from "../describe";
import { say } from "../notice";
import { repeatLabel, shortDay } from "../repeats";

type Open = "category" | "repeat" | "transfer" | "delete" | null;

/**
 * One transaction (Figma 127:39688). Its category and memo change here;
 * Edit has the rest, and the menu splits it, marks it as a Transfer or
 * deletes it. `choose`, the moment a push's Change button was pressed, opens
 * it on its categories.
 */
export function TransactionDetailScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { id = "", choose } = useLocalSearchParams<{
    id: string;
    choose?: string;
  }>();
  const { data: tx, isError, error, refetch } = useTransaction(id);
  const accounts = usePlanAccounts();
  const { edit, setRepeat, unmarkTransfer } = useTransactionActions(id);
  const [open, setOpenState] = useState<Open>(null);
  const [openings, setOpenings] = useState(0);
  const setOpen = (next: Open) => {
    if (next) setOpenings((n) => n + 1);
    setOpenState(next);
  };
  const [chose, setChose] = useState<string>();
  if (tx && choose !== chose) {
    setChose(choose);
    if (choose && !tx.transfer_id) setOpen("category");
  }
  const planId = useSession((state) => state.planId) ?? "";
  const currency = usePlanCurrency();
  const account = accounts.data?.find((a) => a.id === tx?.account_id);

  const splitIt = () =>
    router.push({
      pathname: "/edit-transaction/[id]",
      params: { id, split: "1" },
    });
  const unmark = () =>
    unmarkTransfer.mutate(undefined, {
      onSuccess: (left) => {
        // This was the half MoniMata recorded, so it's gone: show the bank's.
        if (left.id !== id) {
          router.replace({
            pathname: "/transaction/[id]",
            params: { id: left.id },
          });
        }
      },
      onError: (e) => say(errorMessage(e)),
    });

  if (!tx) {
    return (
      <View
        style={[styles.screen, { backgroundColor: colors.background.screen }]}
      >
        <Stack.Screen options={stackHeader(colors, "")} />
        {isError ? (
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

  const ours = isOurs(tx);
  const menu: MenuItem[] = ours
    ? []
    : [
        ...(tx.type === "debit" && !tx.transfer_id
          ? [{ id: "split", title: tx.is_split ? "Edit split" : "Split" }]
          : []),
        tx.transfer_id
          ? { id: "unmark", title: "Not a transfer" }
          : { id: "transfer", title: "Mark as transfer" },
        { id: "delete", title: "Delete", destructive: true },
      ];

  return (
    <View
      style={[styles.screen, { backgroundColor: colors.background.screen }]}
    >
      <Stack.Screen
        options={{
          ...stackHeader(colors, "Transaction"),
          ...headerActions(colors, [
            ...(canEdit(tx)
              ? [
                  {
                    icon: "edit" as const,
                    accessibilityLabel: "Edit transaction",
                    onPress: () =>
                      router.push({
                        pathname: "/edit-transaction/[id]",
                        params: { id },
                      }),
                    testID: "transaction-edit",
                  },
                ]
              : []),
            ...(menu.length > 0
              ? [
                  {
                    accessibilityLabel: "Transaction options",
                    sections: [{ items: menu }],
                    onSelect: (item: string) => {
                      if (item === "split") splitIt();
                      else if (item === "unmark") unmark();
                      else setOpen(item as Open);
                    },
                    testID: "transaction-menu",
                  },
                ]
              : []),
          ]),
        }}
      />
      <KeyboardScrollView
        contentContainerStyle={styles.content}
        testID="transaction-detail"
      >
        <Summary tx={tx} currency={currency} />
        <Filed
          tx={tx}
          accounts={accounts.data ?? []}
          currency={currency}
          busy={edit.isPending}
          onChooseCategory={() => setOpen("category")}
          onSplit={splitIt}
        />
        <Asked tx={tx} />
        {edit.isError ? (
          <Text tone="danger" accessibilityLiveRegion="polite">
            {errorMessage(edit.error)}
          </Text>
        ) : null}
        {ours ? null : (
          <Memo
            key={tx.memo ?? ""}
            memo={tx.memo ?? ""}
            onSave={(memo) => edit.mutate({ memo: memo || null })}
          />
        )}
        {ours || account?.closed_at ? null : (
          <View style={styles.repeat}>
            <SelectField
              label="Repeats"
              value={repeatLabel(tx.repeat)}
              onPress={() => {
                setRepeat.reset();
                setOpen("repeat");
              }}
              testID="transaction-repeat"
            />
            {tx.repeat ? (
              <Text variant="bodySmall" tone="secondary">
                Next on {shortDay(tx.repeat.next_due)}
              </Text>
            ) : null}
          </View>
        )}
        <Facts tx={tx} account={account} />
        <Nudges id={id} />
      </KeyboardScrollView>

      <CategoryPicker
        key={`category-${openings}`}
        isPresented={open === "category"}
        onDismiss={() => setOpen(null)}
        currency={currency}
        selected={tx.category_id}
        onPick={(categoryId) => {
          if (categoryId === tx.category_id && !tx.is_split) return;
          selectionFeedback();
          edit.mutate(
            { category_id: categoryId },
            { onSuccess: (edited) => void offerOthers(planId, edited) },
          );
        }}
        none={tx.type === "credit" ? "income" : undefined}
        onSplit={tx.type === "debit" ? splitIt : undefined}
      />
      <RepeatSheet
        key={`repeat-${openings}`}
        isPresented={open === "repeat"}
        onDismiss={() => setOpen(null)}
        repeat={tx.repeat ?? null}
        day={dayOf(new Date(tx.date))}
        due={tx.repeat?.next_due}
        action="Save"
        saving={setRepeat.isPending}
        error={setRepeat.isError ? errorMessage(setRepeat.error) : null}
        onSave={(repeat) => {
          if (!repeat && !tx.repeat) setOpen(null);
          else setRepeat.mutate(repeat, { onSuccess: () => setOpen(null) });
        }}
      />
      <TransferSheet
        key={`transfer-${openings}`}
        isPresented={open === "transfer"}
        onDismiss={() => setOpen(null)}
        tx={tx}
        accounts={accounts.data ?? []}
      />
      <DeleteTransactionSheet
        key={`delete-${openings}`}
        isPresented={open === "delete"}
        onDismiss={() => setOpen(null)}
        tx={tx}
        account={account}
        onDeleted={() => {
          router.back();
          say("Transaction deleted");
        }}
      />
      <TransactionSnackbar />
    </View>
  );
}

/** What it was, how much, and when. */
function Summary({
  tx,
  currency,
}: {
  tx: TransactionDetail;
  currency: string;
}) {
  const when = new Date(tx.date);
  // What MoniMata dates itself has a day, but no time worth showing.
  const time = isOurs(tx) || tx.from_repeat ? "" : `, ${timeLabel(when)}`;
  return (
    <View style={styles.summary}>
      <Text variant="titleLarge" accessibilityRole="header">
        {tx.display_name || tx.narration}
      </Text>
      <Amount
        amount={tx.amount}
        currency={currency}
        variant="headlineMedium"
        tone="signed"
        sign="always"
        testID="transaction-amount"
      />
      <Text tone="secondary">
        {dayLabel(when)}
        {time}
      </Text>
    </View>
  );
}

/** Its category, its split lines, or the Transfer's other account. */
function Filed({
  tx,
  accounts,
  currency,
  busy,
  onChooseCategory,
  onSplit,
}: {
  tx: TransactionDetail;
  accounts: readonly Account[];
  currency: string;
  busy: boolean;
  onChooseCategory: () => void;
  onSplit: () => void;
}) {
  const router = useRouter();
  const names = useCategoryNames();
  if (isOurs(tx)) {
    return (
      <Card padded variant="filled">
        <Text>
          {tx.narration === "Starting balance"
            ? "What this account held when you added it. "
            : "MoniMata added this to match your bank's balance. "}
          To change the balance, reconcile the account.
        </Text>
      </Card>
    );
  }
  if (tx.other_half) {
    const other = accounts.find((a) => a.id === tx.other_half?.account_id);
    const otherId = tx.other_half.id;
    return (
      <ListGroup>
        <ListRow
          title={other?.name ?? "Another account"}
          subtitle={tx.type === "debit" ? "Transferred to" : "Transferred from"}
          accessory="chevron"
          onPress={() =>
            router.push({
              pathname: "/transaction/[id]",
              params: { id: otherId },
            })
          }
          testID="transaction-other-half"
        />
      </ListGroup>
    );
  }
  if (tx.is_split) {
    return (
      <Animated.View entering={FadeIn.duration(motion.duration.base)}>
        <ListGroup
          title="Split"
          titleAccessory={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Edit split"
              onPress={onSplit}
              hitSlop={space[3]}
              testID="transaction-edit-split"
            >
              <Text variant="labelLarge" tone="brand">
                Edit
              </Text>
            </Pressable>
          }
        >
          {tx.splits.map((line) => (
            <ListRow
              key={line.id}
              title={names.get(line.category_id ?? "") ?? "Category"}
              subtitle={line.memo ?? undefined}
              trailing={<Amount amount={line.amount} currency={currency} />}
            />
          ))}
        </ListGroup>
      </Animated.View>
    );
  }
  return (
    <SelectField
      label="Category"
      value={
        tx.category_id
          ? (names.get(tx.category_id) ?? "Category")
          : tx.type === "credit"
            ? "Ready to Assign"
            : undefined
      }
      placeholder="Choose a category"
      onPress={onChooseCategory}
      disabled={busy}
      testID="transaction-category"
    />
  );
}

/** What Review asks about it: a Prediction is confirmed here, the rest there. */
function Asked({ tx }: { tx: TransactionDetail }) {
  const router = useRouter();
  const { confirm, confirming } = useConfirm();
  const confirms = tx.predicted && !tx.possible_duplicate_of;
  // Spending with no category is asked by the empty field above.
  const asks = confirms || tx.possible_duplicate_of || tx.type === "credit";
  if (!tx.to_review || !asks) return null;
  return (
    <Card
      padded
      variant="filled"
      style={styles.asked}
      testID="transaction-asked"
    >
      <Text style={styles.askedText}>
        {confirms
          ? "MoniMata predicted this category."
          : tx.possible_duplicate_of
            ? "This may be in your plan twice."
            : "Is this a refund, or income?"}
      </Text>
      {confirms ? (
        <Button
          label="Confirm"
          size="sm"
          disabled={confirming}
          onPress={() => void confirm(tx.id, tx.display_name || tx.narration)}
          testID="transaction-confirm"
        />
      ) : (
        <Button
          label="Review"
          size="sm"
          onPress={() =>
            router.push({ pathname: "/review", params: { first: tx.id } })
          }
          testID="transaction-review"
        />
      )}
    </Card>
  );
}

/** The memo, saved when the user leaves it. */
function Memo({
  memo,
  onSave,
}: {
  memo: string;
  onSave: (memo: string) => void;
}) {
  const [text, setText] = useState(memo);
  const save = useEffectEvent(() => {
    if (text.trim() !== memo) onSave(text.trim());
  });
  // Going back with the keyboard still up never blurs the field.
  useEffect(() => () => save(), []);
  return (
    <TextField
      label="Memo"
      value={text}
      onChangeText={setText}
      onBlur={() => {
        if (text.trim() !== memo) onSave(text.trim());
      }}
      placeholder="A note to yourself"
      maxLength={500}
      multiline
      testID="transaction-memo"
    />
  );
}

/** Its account, the bank's own words, where it came from, and who did what. */
function Facts({
  tx,
  account,
}: {
  tx: TransactionDetail;
  account: Account | undefined;
}) {
  const router = useRouter();
  const me = useSession((state) => state.userId);
  const plan = useCurrentPlan().data;
  const people = plan ? whoDidIt(tx, plan.members, me) : [];
  const shown = tx.display_name || tx.narration;
  return (
    <ListGroup title="Details">
      {account ? (
        <ListRow
          title={account.name}
          subtitle="Account"
          accessory="chevron"
          onPress={() =>
            router.push({
              pathname: "/account/[id]",
              params: { id: account.id },
            })
          }
          testID="transaction-account"
        />
      ) : null}
      {tx.narration && tx.narration !== shown ? (
        <ListRow title={tx.narration} subtitle="Your bank's description" />
      ) : null}
      <ListRow
        title={sourceLine(tx, account)}
        subtitle={
          tx.counts === false
            ? "From before the starting balance, so it isn't in your plan"
            : undefined
        }
        testID="transaction-source"
      />
      {people.map(({ who, did }) => (
        <ListRow key={did} title={who} subtitle={did} />
      ))}
    </ListGroup>
  );
}

/** The Nudges it set off. */
function Nudges({ id }: { id: string }) {
  const nudges = useTransactionNudges(id);
  const sheet = useNudgeSheet();
  if (!nudges.data || nudges.data.length === 0) return null;
  return (
    <View style={styles.section}>
      <Text variant="titleMedium" accessibilityRole="header">
        Nudges
      </Text>
      <View style={styles.nudges}>
        {nudges.data.map((nudge, i, all) => (
          <NudgeRow
            key={nudge.id}
            nudge={nudge}
            position={positionOf(i, all.length)}
            onPress={() => sheet.open(nudge)}
          />
        ))}
      </View>
      <NudgeSheet {...sheet.props} here="transaction" />
    </View>
  );
}

const styles = StyleSheet.create({
  nudges: { gap: LIST_GAP },
  screen: { flex: 1 },
  empty: { marginTop: space[12], marginHorizontal: layout.screenPadding },
  content: {
    padding: layout.screenPadding,
    paddingBottom: space[12],
    gap: layout.sectionGap,
  },
  summary: { gap: space[1] },
  asked: { flexDirection: "row", alignItems: "center", gap: space[4] },
  askedText: { flex: 1 },
  repeat: { gap: space[1.5] },
  section: { gap: space[3] },
});
