// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { BudgetCategory } from "@monimata/shared-types";
import { ArrowLeft } from "@untitledui/icons/ArrowLeft";
import { Stars02 } from "@untitledui/icons/Stars02";
import { useMemo, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";

import { errorMessage } from "@/lib/api/errors";
import { formatMoney, parseAmount, typedAmount } from "@/lib/money/format";
import { useMoneyText } from "@/lib/money/useMoneyText";
import {
  Amount,
  AmountField,
  Button,
  ChoiceMenu,
  Chip,
  Emoji,
  IconButton,
  IconTile,
  ListGroup,
  ListRow,
  SearchField,
  Sheet,
  SheetEnd,
  sheetScroll,
  Text,
  space,
} from "@/ui";

import { useMakeChange } from "../api/changes";
import type { Month } from "../month";
import { READY_TO_ASSIGN } from "../moves";
import { AutoAssignOptions } from "./AutoAssignOptions";

/** Where money comes from: a category's id, or Ready to Assign. */
const RTA = "ready-to-assign";

type Props = {
  isPresented: boolean;
  onDismiss: () => void;
  month: Month;
  currency: string;
  categories: readonly BudgetCategory[];
  /** Milliunits; may be negative. */
  readyToAssign: number;
  /** Opens on the amount for this category (category detail's Assign, 7i). */
  to?: string;
  /** Moves from this category instead of Ready to Assign (Move money, 7i). */
  from?: string;
};

/** What it still needs this month, with covering it when it's overspent. */
const neededBy = (category: BudgetCategory | null) =>
  category?.required_this_month ?? 0;

/**
 * Assign and move money in one sheet: choose a category, then how
 * much and where it comes from. From Ready to Assign it's an assignment,
 * which may take Ready to Assign below zero; from another category
 * it's a move, up to that category's Available. Auto-assign goes
 * through every category at once. Each is one change, undoable.
 *
 * Give it a new `key` for each opening, so it starts afresh.
 */
export function AssignSheet({
  isPresented,
  onDismiss,
  month,
  currency,
  categories,
  readyToAssign,
  to,
  from,
}: Props) {
  const [target, setTarget] = useState<string | null>(to ?? null);
  const [source, setSource] = useState<string>(from ?? RTA);
  const [auto, setAuto] = useState(false);
  const [query, setQuery] = useState("");
  const [text, setText] = useState("");
  const money = useMoneyText(currency);
  const change = useMakeChange();

  const chosen = categories.find((c) => c.id === target) ?? null;
  const sourceCategory = categories.find((c) => c.id === source) ?? null;
  const moving = sourceCategory !== null;
  const amount = parseAmount(text, currency);
  const tooMuch =
    moving && amount !== null && amount > sourceCategory.available;
  const needed = neededBy(chosen);
  const all = moving ? sourceCategory.available : readyToAssign;

  const close = () => {
    onDismiss();
  };

  const save = () => {
    if (!chosen || !amount) return;
    change.mutate(
      {
        kind: moving ? "move" : "assign",
        month,
        moves: [
          {
            from_category_id: moving ? sourceCategory.id : null,
            to_category_id: chosen.id,
            amount,
          },
        ],
      },
      { onSuccess: close },
    );
  };

  // Where the amount is only an extra to the words, hiding it drops it.
  const withAmount = (words: string, amount: number, between = " ") =>
    money.hidden ? words : `${words}${between}${money.shown(amount)}`;
  const sources = [
    {
      value: RTA,
      label: withAmount(READY_TO_ASSIGN, readyToAssign, " · "),
      short: READY_TO_ASSIGN,
    },
    ...categories
      .filter((c) => c.available > 0 && c.id !== target)
      .map((c) => ({
        value: c.id,
        label: withAmount(c.name, c.available, " · "),
        short: c.name,
      })),
  ];

  const footer = chosen ? (
    <View style={styles.footer}>
      {change.isError ? (
        <Text variant="bodyMedium" tone="danger" accessibilityRole="alert">
          {errorMessage(change.error)}
        </Text>
      ) : null}
      <Button
        // What's in the field above, so it shows even while amounts are hidden.
        label={
          amount
            ? `${moving ? "Move" : "Assign"} ${formatMoney(amount, currency)}`
            : moving
              ? "Move"
              : "Assign"
        }
        onPress={save}
        disabled={!amount || tooMuch}
        loading={change.isPending}
        testID="assign-save"
      />
    </View>
  ) : undefined;

  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      title={auto ? "Auto-assign" : moving ? "Move money" : "Assign"}
      subtitle={
        chosen ? undefined : `${READY_TO_ASSIGN}: ${money.shown(readyToAssign)}`
      }
      subtitleLabel={`${READY_TO_ASSIGN}: ${money.spoken(readyToAssign)}`}
      size="tall"
      footer={footer}
      testID="assign-sheet"
    >
      {chosen ? (
        <View style={styles.amount}>
          <View style={styles.chosen}>
            {to ? null : (
              <IconButton
                icon={ArrowLeft}
                accessibilityLabel="Choose another category"
                onPress={() => setTarget(null)}
                testID="assign-back"
              />
            )}
            <Emoji emoji={chosen.emoji ?? "📁"} box={40} />
            <View style={styles.flex}>
              <Text variant="bodyLarge">{chosen.name}</Text>
              <Text
                variant="bodyMedium"
                tone="secondary"
                accessibilityLabel={`Available ${money.spoken(chosen.available)}`}
              >
                Available{" "}
                <Amount
                  amount={chosen.available}
                  currency={currency}
                  variant="bodyMedium"
                  tone={chosen.available < 0 ? "danger" : "secondary"}
                />
              </Text>
            </View>
          </View>
          <AmountField
            label="Amount"
            value={text}
            onChangeText={setText}
            autoFocus
            error={
              tooMuch
                ? money.hidden
                  ? `That's more than ${sourceCategory.name} has`
                  : `${sourceCategory.name} has ${money.shown(sourceCategory.available)}`
                : text && amount === null
                  ? "Type an amount, like 2500"
                  : undefined
            }
            testID="assign-amount"
          />
          <View style={styles.chips}>
            {needed > 0 ? (
              <Chip
                label={withAmount("Needed", needed)}
                selected={amount === needed}
                role="button"
                onPress={() => setText(typedAmount(needed))}
              />
            ) : null}
            {all > 0 ? (
              <Chip
                label={withAmount("All", all)}
                selected={amount === all}
                role="button"
                onPress={() => setText(typedAmount(all))}
              />
            ) : null}
          </View>
          <View style={styles.from}>
            <Text variant="bodyLarge">From</Text>
            <ChoiceMenu
              value={source}
              options={sources}
              onChange={setSource}
              accessibilityLabel="Take the money from"
              testID="assign-from"
            />
          </View>
        </View>
      ) : auto ? (
        <AutoAssignOptions
          month={month}
          currency={currency}
          anyNeeded={categories.some((c) => neededBy(c) > 0)}
          onBack={() => setAuto(false)}
          onDone={close}
        />
      ) : (
        <CategoryChoice
          categories={categories}
          currency={currency}
          query={query}
          onQuery={setQuery}
          onChoose={setTarget}
          // It works from Ready to Assign, not from the category being moved from.
          onAuto={moving ? undefined : () => setAuto(true)}
        />
      )}
    </Sheet>
  );
}

type ChoiceProps = {
  categories: readonly BudgetCategory[];
  currency: string;
  query: string;
  onQuery: (query: string) => void;
  onChoose: (id: string) => void;
  onAuto?: () => void;
};

/** The categories, the ones that still need money first, with a search. */
function CategoryChoice({
  categories,
  currency,
  query,
  onQuery,
  onChoose,
  onAuto,
}: ChoiceProps) {
  const money = useMoneyText(currency);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return categories
      .filter((c) => !q || c.name.toLowerCase().includes(q))
      .sort((a, b) => Number(neededBy(b) > 0) - Number(neededBy(a) > 0));
  }, [categories, query]);

  return (
    <View style={styles.choice}>
      <SearchField
        value={query}
        onChangeText={onQuery}
        placeholder="Search categories"
      />
      <ScrollView
        style={[styles.flex, sheetScroll.view]}
        contentContainerStyle={sheetScroll.content}
        keyboardShouldPersistTaps="handled"
      >
        <ListGroup>
          {onAuto && !query ? (
            <ListRow
              title="Auto-assign"
              subtitle="All your categories at once"
              leading={<IconTile icon={Stars02} />}
              accessory="chevron"
              onPress={onAuto}
              testID="assign-auto"
            />
          ) : null}
          {shown.map((c) => (
            <ListRow
              key={c.id}
              title={c.name}
              subtitle={
                neededBy(c) > 0
                  ? `${money.shown(neededBy(c))} needed`
                  : undefined
              }
              accessibilityLabel={[
                c.name,
                ...(neededBy(c) > 0
                  ? [`${money.spoken(neededBy(c))} needed`]
                  : []),
                `Available ${money.spoken(c.available)}`,
              ].join(", ")}
              leading={<IconTile icon={c.emoji ?? "📁"} />}
              trailing={
                <Amount
                  amount={c.available}
                  currency={currency}
                  variant="labelLarge"
                  tone={c.available < 0 ? "danger" : "primary"}
                />
              }
              onPress={() => onChoose(c.id)}
              testID={`assign-to-${c.id}`}
            />
          ))}
        </ListGroup>
        {shown.length === 0 ? (
          <Text variant="bodyMedium" tone="secondary" style={styles.none}>
            No category called “{query.trim()}”
          </Text>
        ) : null}
        <SheetEnd />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  choice: { flex: 1, gap: space[3] },
  none: { textAlign: "center", marginTop: space[6] },
  amount: { gap: space[4] },
  chosen: { flexDirection: "row", alignItems: "center", gap: space[3] },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space[2] },
  from: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    columnGap: space[3],
  },
  footer: { gap: space[2] },
});
