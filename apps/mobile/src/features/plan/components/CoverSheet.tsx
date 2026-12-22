import type { BudgetCategory } from "@monimata/shared-types";
import { CoinsStacked01 } from "@untitledui/icons/CoinsStacked01";
import { Plus } from "@untitledui/icons/Plus";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";

import { errorMessage } from "@/lib/api/errors";
import { formatMoney } from "@/lib/money/format";
import {
  Amount,
  Button,
  Emoji,
  IconTile,
  ProgressBar,
  SearchField,
  Sheet,
  Text,
  radius,
  space,
  useTheme,
} from "@/ui";

import { useMakeChange } from "../api/changes";
import type { Month } from "../month";
import { READY_TO_ASSIGN } from "../moves";
import { OverspentPill } from "./OverspentPill";

const RTA = "ready-to-assign";

/** `covering` for Ready to Assign below zero. */
export const READY_TO_ASSIGN_SHORT = "readyToAssign";

type Pick = { source: string; amount: number };

type Props = {
  isPresented: boolean;
  onDismiss: () => void;
  month: Month;
  currency: string;
  /**
   * The overspent category, or Ready to Assign when it's below zero (Q130):
   * then the money comes back from categories.
   */
  covering: BudgetCategory | typeof READY_TO_ASSIGN_SHORT | null;
  categories: readonly BudgetCategory[];
  readyToAssign: number;
};

/**
 * Cover overspending (Figma 110:25020, 110:25585): choose where the money
 * comes from, Ready to Assign or a category with money. A source gives as
 * much as it has, up to what's overspent (Q103); when it isn't enough,
 * "Select another" adds a second. All of it is one change, undoable (Q105).
 *
 * Covering Ready to Assign below zero (Q130) works the same way, from
 * categories only: the money goes back to Ready to Assign.
 *
 * Give it a new `key` for each opening, so it starts afresh.
 */
export function CoverSheet({
  isPresented,
  onDismiss,
  month,
  currency,
  covering,
  categories,
  readyToAssign,
}: Props) {
  const toReady = covering === READY_TO_ASSIGN_SHORT;
  const category = toReady ? null : covering;
  const { colors } = useTheme();
  const [picks, setPicks] = useState<Pick[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(true);
  const [query, setQuery] = useState("");
  const change = useMakeChange();

  const owed = toReady
    ? Math.max(0, -readyToAssign)
    : category
      ? -category.available
      : 0;
  const covered = picks.reduce((sum, p) => sum + p.amount, 0);
  const remaining = Math.max(0, owed - covered);

  const sources = useMemo(() => {
    const used = new Set(picks.map((p) => p.source));
    const q = query.trim().toLowerCase();
    const list = [
      ...(readyToAssign > 0 && !toReady && !used.has(RTA)
        ? [
            {
              id: RTA,
              name: READY_TO_ASSIGN,
              emoji: null,
              available: readyToAssign,
            },
          ]
        : []),
      ...categories
        .filter(
          (c) => c.available > 0 && c.id !== category?.id && !used.has(c.id),
        )
        .map((c) => ({
          id: c.id,
          name: c.name,
          emoji: c.emoji,
          available: c.available,
        })),
    ];
    return list.filter((s) => !q || s.name.toLowerCase().includes(q));
  }, [categories, category?.id, picks, query, readyToAssign, toReady]);

  const chosen = sources.find((s) => s.id === selected) ?? null;
  const give = chosen ? Math.min(chosen.available, remaining) : 0;

  const save = (all: Pick[]) => {
    if (all.length === 0) return;
    if (toReady) {
      // Back to Ready to Assign: an assignment, taken back (the API's rule).
      change.mutate(
        {
          kind: "assign",
          month,
          moves: all.map((p) => ({
            from_category_id: p.source,
            to_category_id: null,
            amount: p.amount,
          })),
        },
        { onSuccess: onDismiss },
      );
      return;
    }
    if (!category) return;
    change.mutate(
      {
        kind: "cover",
        month,
        moves: all.map((p) => ({
          from_category_id: p.source === RTA ? null : p.source,
          to_category_id: category.id,
          amount: p.amount,
        })),
      },
      { onSuccess: onDismiss },
    );
  };

  const take = () => {
    if (!chosen || give <= 0) return;
    const next = [...picks, { source: chosen.id, amount: give }];
    setPicks(next);
    setSelected(null);
    setQuery("");
    if (give >= remaining) save(next);
    else setChoosing(false);
  };

  if (!category && !toReady) return null;

  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      title={toReady ? `Cover ${READY_TO_ASSIGN}` : "Cover overspending"}
      subtitle={
        toReady
          ? "Take money back from categories that have it."
          : "Move money in from where you have it."
      }
      size="tall"
      footer={
        <View style={styles.footer}>
          {change.isError ? (
            <Text variant="bodyMedium" tone="danger" accessibilityRole="alert">
              {errorMessage(change.error)}
            </Text>
          ) : null}
          {choosing ? (
            <Button
              label={
                give > 0 ? `Cover ${formatMoney(give, currency)}` : "Cover"
              }
              onPress={take}
              disabled={give <= 0}
              loading={change.isPending}
              testID="cover-take"
            />
          ) : (
            <Button
              label="Done"
              onPress={() => save(picks)}
              loading={change.isPending}
              testID="cover-done"
            />
          )}
        </View>
      }
      testID="cover-sheet"
    >
      <View style={styles.body}>
        <View
          style={[styles.card, { borderColor: colors.border.default }]}
          accessible
        >
          {category ? (
            <Emoji emoji={category.emoji ?? "📁"} box={40} />
          ) : (
            <IconTile icon={CoinsStacked01} />
          )}
          <View style={styles.flex}>
            <Text variant="bodyLarge">{category?.name ?? READY_TO_ASSIGN}</Text>
            <Text variant="bodyMedium" tone="secondary">
              {remaining > 0
                ? category
                  ? "Overspent"
                  : "Assigned more than you have"
                : "Covered"}
            </Text>
          </View>
          <OverspentPill amount={-remaining} currency={currency} />
        </View>

        {choosing ? (
          <>
            <SearchField
              value={query}
              onChangeText={setQuery}
              placeholder="Search categories"
            />
            <ScrollView
              style={styles.flex}
              contentContainerStyle={styles.sources}
              keyboardShouldPersistTaps="handled"
            >
              {sources.map((s) => {
                const on = s.id === selected;
                return (
                  <Pressable
                    key={s.id}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={`${s.name}, ${formatMoney(s.available, currency)} available`}
                    onPress={() => setSelected(s.id)}
                    style={[
                      styles.card,
                      {
                        borderColor: on
                          ? colors.accent.brandBright
                          : colors.border.default,
                        backgroundColor: on
                          ? colors.background.brandTint
                          : colors.background.card,
                      },
                    ]}
                    testID={`cover-from-${s.id}`}
                  >
                    {s.id === RTA ? (
                      <IconTile icon={CoinsStacked01} />
                    ) : (
                      <Emoji emoji={s.emoji ?? "📁"} box={40} />
                    )}
                    <View style={styles.flex}>
                      <Text variant="bodyLarge">Available</Text>
                      <Text variant="bodyMedium" tone="secondary">
                        {s.name}
                      </Text>
                    </View>
                    <Amount
                      amount={s.available}
                      currency={currency}
                      variant="titleMedium"
                    />
                  </Pressable>
                );
              })}
              {sources.length === 0 ? (
                <Text variant="bodyMedium" tone="secondary" style={styles.none}>
                  {query
                    ? `No category called “${query.trim()}” has money`
                    : toReady
                      ? "No category has money to take back."
                      : "No category has money to spare, and Ready to Assign is empty."}
                </Text>
              ) : null}
            </ScrollView>
          </>
        ) : (
          <View style={styles.progress}>
            <Text variant="bodyMedium" tone="secondary">
              Covered
            </Text>
            <View style={styles.row}>
              <Amount
                amount={covered}
                currency={currency}
                variant="titleLarge"
              />
              <Text variant="bodyMedium" tone="secondary">
                of {formatMoney(owed, currency)}
              </Text>
            </View>
            <ProgressBar
              value={owed > 0 ? covered / owed : 1}
              accessibilityLabel={`${formatMoney(covered, currency)} of ${formatMoney(owed, currency)} covered`}
            />
            {remaining > 0 ? (
              <Button
                label="Select another"
                icon={Plus}
                size="sm"
                variant="secondary"
                onPress={() => setChoosing(true)}
                style={styles.start}
                testID="cover-another"
              />
            ) : null}
          </View>
        )}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { flex: 1, gap: space[3] },
  footer: { gap: space[2] },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    padding: space[3],
    borderWidth: 1,
    borderRadius: radius.lg,
    borderCurve: "continuous",
  },
  sources: { gap: space[2], paddingBottom: space[4] },
  none: { textAlign: "center", marginTop: space[6] },
  progress: { gap: space[2] },
  row: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
  },
  start: { alignSelf: "flex-start", marginTop: space[2] },
});
