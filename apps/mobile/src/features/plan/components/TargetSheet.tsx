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
  DateField,
  Icon,
  KeyboardScrollView,
  OptionRow,
  Sheet,
  Text,
  TextField,
  space,
} from "@/ui";

import { useSetTarget } from "../api/targets";
import { draftOf, needsDate, upsertOf, type Repeat } from "../target";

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
 * sets aside another. Give it a new `key` when it opens.
 */
export function TargetSheet({
  isPresented,
  onDismiss,
  category,
  target,
  currency,
}: Props) {
  const save = useSetTarget(category.id);
  const [draft, setDraft] = useState(() => draftOf(target));
  const [text, setText] = useState(() =>
    draft.amount ? typedAmount(draft.amount) : "",
  );
  const amount = parseAmount(text, currency);
  const body = upsertOf({ ...draft, amount });
  const set = (change: Partial<typeof draft>) =>
    setDraft((d) => ({ ...d, ...change }));
  // What's in the field, so it shows even while amounts are hidden.
  const shown = amount ? formatMoney(amount, currency) : "the amount";

  const close = () => save.mutate(body, { onSuccess: onDismiss });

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
            onPress={close}
            testID="target-save"
          />
          {target ? (
            <Button
              label="Remove target"
              variant="danger"
              loading={save.isPending && save.variables === null}
              onPress={() => save.mutate(null, { onSuccess: onDismiss })}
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
          onChangeText={setText}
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
        <DateField
          label="Needed by"
          value={draft.neededBy}
          onChange={(neededBy) => set({ neededBy })}
          placeholder={
            needsDate(draft.repeat) ? "Pick a date" : "End of the period"
          }
          minimumDate={today()}
          optional={!needsDate(draft.repeat)}
          testID="target-date"
        />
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
