// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { ReceiptDraft, TransactionDetail } from "@monimata/shared-types";
import { HeaderHeightContext } from "expo-router/react-navigation";
import { useContext, useMemo, useState } from "react";
import { Keyboard, KeyboardAvoidingView, StyleSheet, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useCategoryNames } from "@/features/plan";
import { parseAmount, typedAmount } from "@/lib/money/format";
import {
  Button,
  DateTimeField,
  KeyboardScrollView,
  SegmentedPill,
  SelectField,
  Text,
  TextField,
  layout,
  motion,
  space,
  useTheme,
} from "@/ui";

import { usePlanAccounts, useSuggestedCategory } from "../api/transactions";
import { dayOf, isFromUser, isOurs, momentOn, timeOf } from "../describe";
import { NEW_CASH, type Entry } from "../entry";
import { useSettled } from "../hooks/useSettled";
import { repeatLabel } from "../repeats";
import { AccountPicker } from "./AccountPicker";
import { AmountHero, type Way } from "./AmountHero";
import { CategoryPicker } from "./CategoryPicker";
import { ReceiptRow } from "./ReceiptRow";
import { RepeatSheet } from "./RepeatSheet";
import { SplitLines, linesReady, newLine, type Line } from "./SplitLines";

type Props = {
  /** The transaction being edited; left out when adding one. */
  tx?: TransactionDetail;
  /** What one that's still waiting to be sent holds. */
  waiting?: Entry;
  accountId?: string | null;
  categoryId?: string | null;
  /** Opens with the category already being split. */
  splitting?: boolean;
  /** Opens with the choice of a receipt to fill it in from. */
  fromReceipt?: boolean;
  /** Adding from a receipt whose transaction the plan already has. */
  onKnown?: (transactionId: string) => void;
  onSave: (entry: Entry) => void;
  saving: boolean;
  error: string | null;
};

// Short, so they fit side by side at large text sizes: the amount above says
// which in full.
const WAYS = [
  { value: "out", label: "Out" },
  { value: "in", label: "In" },
  { value: "transfer", label: "Transfer" },
] as const satisfies readonly { value: Way; label: string }[];

type Picking = "account" | "to" | "category" | "repeat" | Line | null;

/**
 * Adding or editing a transaction on one screen (Figma 127:36693 and
 * 127:38006): the amount and which way it goes at the top, then what it was.
 * Only the amount and the account are needed.
 */
export function TransactionForm({
  tx,
  waiting,
  accountId: startAccount = null,
  categoryId: startCategory,
  splitting = false,
  fromReceipt = false,
  onKnown = () => {},
  onSave,
  saving,
  error,
}: Props) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const names = useCategoryNames();
  const accounts = usePlanAccounts();
  const open = useMemo(
    () => (accounts.data ?? []).filter((a) => !a.closed_at),
    [accounts.data],
  );
  const [way, setWay] = useState<Way>(
    tx ? (tx.type === "credit" ? "in" : "out") : (waiting?.way ?? "out"),
  );
  const held = tx?.amount ?? waiting?.amount;
  const [text, setText] = useState(held ? typedAmount(held) : "");
  const [accountId, setAccountId] = useState<string | null>(
    tx?.account_id ?? waiting?.accountId ?? startAccount,
  );
  const [toAccountId, setToAccountId] = useState(waiting?.toAccountId ?? null);
  // Undefined until the user chooses: until then the suggestion stands in.
  const [categoryId, setCategoryId] = useState<string | null | undefined>(
    tx ? tx.category_id : waiting ? waiting.categoryId : startCategory,
  );
  const [lines, setLines] = useState<Line[] | null>(() => {
    const splits = tx?.is_split ? tx.splits : waiting?.splits;
    if (splits) {
      return splits.map((s) => ({
        ...newLine(s.category_id, s.amount),
        memo: s.memo ?? undefined,
      }));
    }
    return splitting ? [newLine(tx?.category_id), newLine()] : null;
  });
  const [start] = useState(() => (tx ? new Date(tx.date) : new Date()));
  const [day, setDay] = useState(waiting?.day ?? dayOf(start));
  const [time, setTime] = useState(waiting?.time ?? timeOf(start));
  const [description, setDescription] = useState(
    tx?.narration ?? waiting?.description ?? "",
  );
  const [memo, setMemo] = useState(tx?.memo ?? waiting?.memo ?? "");
  const [repeat, setRepeat] = useState(waiting?.repeat ?? null);
  const [receipt, setReceipt] = useState(waiting?.receipt ?? null);
  const [picking, setPickingState] = useState<Picking>(null);
  const [openings, setOpenings] = useState(0);
  const setPicking = (next: Picking) => {
    if (next) {
      Keyboard.dismiss();
      setOpenings((n) => n + 1);
    }
    setPickingState(next);
  };

  // An account that was closed since is no longer one to add to.
  const from = tx
    ? accountId
    : (open.find((a) => a.id === accountId)?.id ?? null);
  const account =
    (accounts.data ?? []).find((a) => a.id === from) ??
    (tx || open.length !== 1 ? undefined : open[0]);
  const currency = account?.currency ?? open[0]?.currency ?? "NGN";
  const amount = parseAmount(text, currency) ?? 0;

  // The form starts under the header, and the keyboard's position is the
  // window's: Save has to clear it. Known from the first render, since iOS
  // brings the keyboard up before the form could be measured.
  const top = useContext(HeaderHeightContext) ?? 0;

  const isTransferHalf = !!tx?.transfer_id;
  const transfer = way === "transfer";
  const split = way === "out" && !isTransferHalf ? lines : null;
  const settled = tx?.locked ? tx.amount : undefined;
  const writesDescription = !tx || (isFromUser(tx) && !tx.locked);

  // The category, memo and repeat aren't on a receipt, so they stay.
  const fillIn = (draft: ReceiptDraft) => {
    const moves = !tx && !!draft.to_account_id;
    setText(typedAmount(draft.amount));
    setWay(moves ? "transfer" : draft.type === "credit" ? "in" : "out");
    setAccountId(draft.account_id);
    if (moves) setToAccountId(draft.to_account_id ?? null);
    if (draft.date) {
      const when = new Date(draft.date);
      setDay(dayOf(when));
      setTime(timeOf(when));
    }
    if (writesDescription) setDescription(draft.narration);
    setReceipt({ reference: draft.reference ?? null });
  };

  const typedDescription = useSettled(description, 400);
  const suggestion = useSuggestedCategory(
    typedDescription,
    !tx && way === "out" && categoryId === undefined && !split,
  );
  const suggested =
    categoryId === undefined && way === "out" && description.trim()
      ? (suggestion.data ?? null)
      : null;
  const category = categoryId ?? suggested?.category_id ?? null;

  // The dialogs can't rule out a later time today, so the form does. What
  // was already dated later (a clock set wrong) can still be edited.
  const moved = !tx || day !== dayOf(start) || time !== timeOf(start);
  const now = new Date();
  const later = moved && momentOn(day, time, now) > now;

  const ready =
    amount > 0 &&
    !later &&
    !!account &&
    (!transfer || (!!toAccountId && toAccountId !== account.id)) &&
    (!split || linesReady(split, amount, currency));

  const save = () => {
    if (!ready || !account) return;
    onSave({
      way,
      amount,
      accountId: account.id,
      toAccountId: transfer ? toAccountId : null,
      categoryId: transfer || split ? null : category,
      splits:
        split?.map((line) => ({
          category_id: line.categoryId ?? "",
          amount: parseAmount(line.text, currency) ?? 0,
          memo: line.memo,
        })) ?? null,
      day,
      time,
      description: description.trim(),
      memo: memo.trim(),
      repeat,
      receipt,
    });
  };

  const nameOf = (id: string | null) =>
    id === NEW_CASH ? "Cash" : open.find((a) => a.id === id)?.name;

  return (
    <KeyboardAvoidingView
      behavior="padding"
      keyboardVerticalOffset={top}
      style={[styles.flex, { backgroundColor: colors.background.screen }]}
    >
      <View style={styles.flex}>
        <KeyboardScrollView
          style={styles.flex}
          contentContainerStyle={styles.content}
          testID="transaction-form"
        >
          <AmountHero
            way={way}
            currency={currency}
            value={text}
            onChange={setText}
            settled={settled}
            autoFocus={!tx && !waiting && !fromReceipt}
          />
          {tx?.locked || isTransferHalf ? null : (
            <SegmentedPill
              options={tx ? WAYS.slice(0, 2) : WAYS}
              value={way}
              onChange={setWay}
              accessibilityLabel="Which way the money goes"
              testID="transaction-way"
            />
          )}
          {waiting || (tx && !canEdit(tx)) || isTransferHalf ? null : (
            <ReceiptRow
              transactionId={tx?.id}
              choosing={fromReceipt}
              onRead={fillIn}
              onKnown={onKnown}
            />
          )}
          {tx?.locked ? null : (
            <SelectField
              label={transfer ? "From" : "Account"}
              value={account?.name}
              placeholder="Choose an account"
              onPress={() => setPicking("account")}
              testID="transaction-account"
            />
          )}
          {isTransferHalf ? null : transfer ? (
            <SelectField
              key="to"
              label="To"
              value={nameOf(toAccountId)}
              placeholder="Choose an account"
              onPress={() => setPicking("to")}
              error={
                toAccountId && toAccountId === account?.id
                  ? "Choose a different account"
                  : undefined
              }
              testID="transaction-to"
            />
          ) : split ? (
            <SplitLines
              lines={split}
              onChange={setLines}
              total={amount}
              currency={currency}
              names={names}
              onPickCategory={setPicking}
              onJoin={() => {
                setCategoryId(split[0]?.categoryId ?? undefined);
                setLines(null);
              }}
            />
          ) : (
            <View key="category" style={styles.field}>
              <SelectField
                label="Category"
                value={
                  category
                    ? names.get(category)
                    : way === "in"
                      ? "Ready to Assign"
                      : categoryId === null
                        ? "Not sure"
                        : undefined
                }
                placeholder="Optional"
                onPress={() => setPicking("category")}
                testID="transaction-category"
              />
              {suggested ? (
                <Animated.View entering={FadeIn.duration(motion.duration.base)}>
                  <Text
                    variant="bodySmall"
                    tone="secondary"
                    accessibilityLiveRegion="polite"
                  >
                    Suggested from the description. Tap to change it.
                  </Text>
                </Animated.View>
              ) : null}
            </View>
          )}
          {tx?.locked ? null : (
            <DateTimeField
              day={day}
              time={time}
              onChangeDay={setDay}
              onChangeTime={setTime}
              maximumDate={now}
              error={later ? "Later than now" : undefined}
              testID="transaction-date"
            />
          )}
          {tx ? null : (
            <SelectField
              label="Repeats"
              value={repeatLabel(repeat)}
              onPress={() => setPicking("repeat")}
              testID="transaction-repeat"
            />
          )}
          {writesDescription && !transfer ? (
            <TextField
              label="Description"
              value={description}
              onChangeText={setDescription}
              placeholder={way === "in" ? "Who paid you?" : "What was it for?"}
              maxLength={255}
              testID="transaction-description"
            />
          ) : null}
          <TextField
            label="Memo"
            value={memo}
            onChangeText={setMemo}
            placeholder="A note to yourself"
            maxLength={500}
            multiline
            testID="transaction-memo"
          />
        </KeyboardScrollView>
        <View
          style={[styles.footer, { paddingBottom: insets.bottom + space[2] }]}
        >
          {error ? (
            <Text tone="danger" accessibilityLiveRegion="polite">
              {error}
            </Text>
          ) : null}
          <Button
            label={tx ? "Save changes" : "Save"}
            onPress={save}
            disabled={!ready}
            loading={saving}
            testID="transaction-save"
          />
        </View>
      </View>

      <AccountPicker
        isPresented={picking === "account" || picking === "to"}
        onDismiss={() => setPicking(null)}
        title={
          transfer
            ? picking === "to"
              ? "Where did it go?"
              : "Where did it leave?"
            : "Account"
        }
        accounts={
          picking === "to" ? open.filter((a) => a.id !== account?.id) : open
        }
        selected={picking === "to" ? toAccountId : (account?.id ?? null)}
        onPick={picking === "to" ? setToAccountId : setAccountId}
        offerCash={picking === "to"}
      />
      <RepeatSheet
        key={`repeat-${openings}`}
        isPresented={picking === "repeat"}
        onDismiss={() => setPicking(null)}
        repeat={repeat}
        day={day}
        action="Done"
        onSave={(next) => {
          setRepeat(next);
          setPicking(null);
        }}
      />
      <CategoryPicker
        key={`category-${openings}`}
        isPresented={
          picking === "category" ||
          (picking !== null && typeof picking === "object")
        }
        onDismiss={() => setPicking(null)}
        currency={currency}
        selected={
          picking !== null && typeof picking === "object"
            ? picking.categoryId
            : category
        }
        onPick={(id) => {
          if (picking !== null && typeof picking === "object") {
            const { key } = picking;
            setLines(
              (now) =>
                now?.map((l) =>
                  l.key === key ? { ...l, categoryId: id } : l,
                ) ?? null,
            );
          } else {
            setCategoryId(id);
          }
        }}
        none={
          picking !== "category"
            ? undefined
            : way === "in"
              ? "income"
              : // Money out keeps a category once it has one.
                tx?.category_id
                ? undefined
                : "later"
        }
        onSplit={
          picking === "category" && way === "out"
            ? () => setLines([newLine(category), newLine()])
            : undefined
        }
      />
    </KeyboardAvoidingView>
  );
}

/** Whether a form can change anything of this transaction's. */
export function canEdit(tx: TransactionDetail): boolean {
  return !tx.locked && !isOurs(tx);
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
    padding: layout.screenPadding,
    paddingBottom: space[6],
    gap: space[4],
  },
  field: { gap: space[1.5] },
  footer: {
    paddingHorizontal: layout.screenPadding,
    paddingTop: space[2],
    gap: space[2],
  },
});
