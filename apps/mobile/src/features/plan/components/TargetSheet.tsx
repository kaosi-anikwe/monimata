// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { CategoryTarget } from "@monimata/shared-types";
import { ArrowsRight } from "@untitledui/icons/ArrowsRight";
import { PiggyBank01 } from "@untitledui/icons/PiggyBank01";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { errorMessage } from "@/lib/api/errors";
import { formatMoney, parseAmount, typedAmount } from "@/lib/money/format";
import {
  AmountField,
  Button,
  ChipGroup,
  ChoiceMenu,
  DateField,
  Icon,
  KeyboardScrollView,
  OptionRow,
  SettingRow,
  Sheet,
  Text,
  TextField,
  space,
} from "@/ui";

import { useSetTarget } from "../api/targets";
import {
  MONTH_DAYS,
  WEEKDAYS,
  draftOf,
  missingSomeMonths,
  needsDate,
  upsertOf,
  type Repeat,
  type TargetDraft,
} from "../target";

type Props = {
  isPresented: boolean;
  onDismiss: () => void;
  category: { id: string; name: string };
  /** Its target now; null or undefined for a new one. */
  target: CategoryTarget | null | undefined;
  currency: string;
};

const REPEATS = [
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
  { value: "yearly", label: "Yearly" },
  { value: "date", label: "By date" },
] as const;

/** Today at midnight: the first day a target can fall due. */
function today(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

/**
 * A category's target (Figma 115:31139): how much, how often, by
 * when and why, and for a repeating one whether next time it refills or
 * sets aside another. It can open before `target` has loaded: what the user
 * has changed stays. Give it a new `key` when it opens, and not before it has
 * closed, or it never hears that it saved.
 */
export function TargetSheet({
  isPresented,
  onDismiss,
  category,
  target: latest,
  currency,
}: Props) {
  const save = useSetTarget(category.id);
  // The target it had when it was saved, so the form stays as it is while the
  // sheet closes.
  const [before, setBefore] = useState<{ target: Props["target"] } | null>(
    null,
  );
  const target = before ? before.target : latest;
  const [changes, setChanges] = useState<Partial<TargetDraft>>({});
  const set = (change: Partial<TargetDraft>) =>
    setChanges((c) => ({ ...c, ...change }));
  const [typed, setTyped] = useState<string | null>(null);
  const start = draftOf(target);
  const text = typed ?? (start.amount ? typedAmount(start.amount) : "");
  const amount = parseAmount(text, currency);
  const draft = { ...start, ...changes, amount };
  const body = upsertOf(draft);
  // What's in the field, so it shows even while amounts are hidden.
  const shown = amount ? formatMoney(amount, currency) : "the amount";

  const saveAndClose = (next: typeof body) => {
    setBefore({ target });
    save.mutate(next, { onSuccess: onDismiss });
  };

  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      title={`${category.name} target`}
      subtitle="What it needs, and by when"
      size="tall"
      footer={
        <>
          {save.isError ? (
            <Text tone="danger" accessibilityLiveRegion="polite">
              {errorMessage(save.error)}
            </Text>
          ) : null}
          <Button
            label="Save target"
            disabled={body === null}
            loading={save.isPending && save.variables !== null}
            onPress={() => saveAndClose(body)}
            testID="target-save"
          />
          {target ? (
            <Button
              label="Remove target"
              variant="danger"
              loading={save.isPending && save.variables === null}
              onPress={() => saveAndClose(null)}
              testID="target-remove"
            />
          ) : null}
        </>
      }
      testID="target-sheet"
    >
      <KeyboardScrollView
        style={styles.scroll}
        contentContainerStyle={styles.body}
        testID="target-form"
      >
        <AmountField
          label="I need"
          value={text}
          onChangeText={setTyped}
          error={
            text && amount === null ? "Type an amount, like 2500" : undefined
          }
          testID="target-amount"
        />
        <ChipGroup
          label="Repeat"
          options={REPEATS}
          value={draft.repeat}
          onChange={(repeat: Repeat) => set({ repeat })}
        />
        {needsDate(draft.repeat) ? (
          <DateField
            label="Needed by"
            value={draft.date}
            onChange={(date) => set({ date })}
            minimumDate={today()}
            testID="target-date"
          />
        ) : draft.repeat === "weekly" ? (
          <SettingRow
            title="Needed by"
            control={
              <ChoiceMenu
                value={String(draft.weekday)}
                options={WEEKDAYS}
                onChange={(day) => set({ weekday: Number(day) })}
                accessibilityLabel="Needed by"
                testID="target-weekday"
              />
            }
          />
        ) : (
          <SettingRow
            title="Needed by"
            description={
              missingSomeMonths(draft.monthDay)
                ? "In shorter months, the last day"
                : undefined
            }
            control={
              <ChoiceMenu
                value={String(draft.monthDay)}
                options={MONTH_DAYS}
                onChange={(day) => set({ monthDay: Number(day) })}
                accessibilityLabel="Needed by"
                testID="target-month-day"
              />
            }
          />
        )}
        <TextField
          label="Reason"
          value={draft.reason}
          onChangeText={(reason) => set({ reason })}
          placeholder="What it's for (optional)"
          maxLength={60}
          testID="target-reason"
        />
        {draft.repeat !== "date" ? (
          <View style={styles.next}>
            <Text variant="titleSmall" accessibilityRole="header">
              Next time I&apos;d like to
            </Text>
            <OptionRow
              role="radio"
              label={`Refill up to ${shown}`}
              description="Top up only what you spent"
              leading={<Icon icon={ArrowsRight} size="md" tone="secondary" />}
              selected={draft.behavior === "refill"}
              onPress={() => set({ behavior: "refill" })}
              testID="target-refill"
            />
            <OptionRow
              role="radio"
              label={`Set aside another ${shown}`}
              description="Most people choose this"
              leading={<Icon icon={PiggyBank01} size="md" tone="secondary" />}
              selected={draft.behavior === "set_aside"}
              onPress={() => set({ behavior: "set_aside" })}
              testID="target-set-aside"
            />
          </View>
        ) : null}
      </KeyboardScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  body: { gap: space[4], paddingBottom: space[4] },
  next: { gap: space[2] },
});
