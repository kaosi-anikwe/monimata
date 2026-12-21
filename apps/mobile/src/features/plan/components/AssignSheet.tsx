import type { BudgetCategory } from "@monimata/shared-types";
import { ArrowLeft } from "@untitledui/icons/ArrowLeft";
import { Stars02 } from "@untitledui/icons/Stars02";
import { useMemo, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";

import { errorMessage } from "@/lib/api/errors";
import { formatMoney, parseAmount } from "@/lib/money/format";
import {
  Amount,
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
  Text,
  TextField,
  space,
} from "@/ui";

import { useFillTargets, useMakeChange } from "../api/changes";
import type { Month } from "../month";
import { READY_TO_ASSIGN } from "../moves";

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

/**
 * Assign and move money in one sheet (Q101): choose a category, then how
 * much and where it comes from. From Ready to Assign it's an assignment,
 * which may take Ready to Assign below zero (Q102); from another category
 * it's a move, up to that category's Available. "Fill what targets need"
 * runs the API's auto-assign. Each is one change, undoable (Q105).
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
  const [query, setQuery] = useState("");
  const [text, setText] = useState("");
  const change = useMakeChange();
  const fill = useFillTargets();

  const chosen = categories.find((c) => c.id === target) ?? null;
  const sourceCategory = categories.find((c) => c.id === source) ?? null;
  const moving = sourceCategory !== null;
  const amount = parseAmount(text, currency);
  const tooMuch =
    moving && amount !== null && amount > sourceCategory.available;
  const needed = chosen?.progress.needed ?? 0;
  const anyNeeded = categories.some((c) => c.progress.needed > 0);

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

  const sources = [
    {
      value: RTA,
      label: `${READY_TO_ASSIGN} · ${formatMoney(readyToAssign, currency)}`,
      short: READY_TO_ASSIGN,
    },
    ...categories
      .filter((c) => c.available > 0 && c.id !== target)
      .map((c) => ({
        value: c.id,
        label: `${c.name} · ${formatMoney(c.available, currency)}`,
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
      title={moving ? "Move money" : "Assign"}
      subtitle={
        chosen
          ? undefined
          : `${READY_TO_ASSIGN}: ${formatMoney(readyToAssign, currency)}`
      }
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
              <Text variant="bodyMedium" tone="secondary">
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
          <TextField
            label="Amount"
            value={text}
            onChangeText={setText}
            keyboardType="decimal-pad"
            autoFocus
            error={
              tooMuch
                ? `${sourceCategory.name} has ${formatMoney(sourceCategory.available, currency)}`
                : text && amount === null
                  ? "Type an amount, like 2500"
                  : undefined
            }
            testID="assign-amount"
          />
          <View style={styles.chips}>
            {needed > 0 ? (
              <Chip
                label={`Needed ${formatMoney(needed, currency)}`}
                selected={amount === needed}
                role="button"
                onPress={() => setText(plain(needed))}
              />
            ) : null}
            {(moving ? sourceCategory.available : readyToAssign) > 0 ? (
              <Chip
                label={`All ${formatMoney(moving ? sourceCategory.available : readyToAssign, currency)}`}
                selected={
                  amount === (moving ? sourceCategory.available : readyToAssign)
                }
                role="button"
                onPress={() =>
                  setText(
                    plain(moving ? sourceCategory.available : readyToAssign),
                  )
                }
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
      ) : (
        <CategoryChoice
          categories={categories}
          currency={currency}
          query={query}
          onQuery={setQuery}
          onChoose={setTarget}
          fill={
            anyNeeded && readyToAssign > 0
              ? {
                  busy: fill.isPending,
                  error: fill.isError ? errorMessage(fill.error) : null,
                  run: () => fill.mutate(month, { onSuccess: close }),
                }
              : null
          }
        />
      )}
    </Sheet>
  );
}

/** Milliunits → what a person would type: 2_500_000 → "2500". */
function plain(amount: number): string {
  return String(amount / 1000);
}

type ChoiceProps = {
  categories: readonly BudgetCategory[];
  currency: string;
  query: string;
  onQuery: (query: string) => void;
  onChoose: (id: string) => void;
  fill: { busy: boolean; error: string | null; run: () => void } | null;
};

/** The categories, the ones that still need money first, with a search. */
function CategoryChoice({
  categories,
  currency,
  query,
  onQuery,
  onChoose,
  fill,
}: ChoiceProps) {
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return categories
      .filter((c) => !q || c.name.toLowerCase().includes(q))
      .sort(
        (a, b) => Number(b.progress.needed > 0) - Number(a.progress.needed > 0),
      );
  }, [categories, query]);

  return (
    <View style={styles.choice}>
      <SearchField
        value={query}
        onChangeText={onQuery}
        placeholder="Search categories"
      />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
      >
        {fill && !query ? (
          <ListGroup>
            <ListRow
              title={fill.busy ? "Filling…" : "Fill what targets need"}
              subtitle={
                fill.error ?? "Assigns from Ready to Assign, most urgent first"
              }
              leading={<IconTile icon={Stars02} />}
              onPress={fill.busy ? undefined : fill.run}
              testID="assign-fill"
            />
          </ListGroup>
        ) : null}
        <ListGroup>
          {shown.map((c) => (
            <ListRow
              key={c.id}
              title={c.name}
              subtitle={
                c.progress.needed > 0
                  ? `${formatMoney(c.progress.needed, currency)} needed`
                  : undefined
              }
              leading={<Emoji emoji={c.emoji ?? "📁"} box={40} />}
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
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  choice: { flex: 1, gap: space[3] },
  list: { gap: space[3], paddingBottom: space[4] },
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
