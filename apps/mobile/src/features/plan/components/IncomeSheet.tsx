// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { IncomeSource } from "@monimata/shared-types";
import { Plus } from "@untitledui/icons/Plus";
import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";

import { errorMessage } from "@/lib/api/errors";
import { parseAmount, typedAmount } from "@/lib/money/format";
import {
  Amount,
  AmountField,
  Button,
  ListGroup,
  ListRow,
  Sheet,
  sheetScroll,
  Text,
  TextField,
  space,
} from "@/ui";

import { useSetIncome } from "../api/categories";

type Props = {
  isPresented: boolean;
  onDismiss: () => void;
  sources: IncomeSource[];
  currency: string;
};

type Draft = { name: string; amount: number };

/**
 * Monthly income (Figma 110:26748): where the plan's money comes from
 * each month. Each source saves as it's changed. Give it a new `key` when
 * it opens.
 */
export function IncomeSheet({
  isPresented,
  onDismiss,
  sources,
  currency,
}: Props) {
  const save = useSetIncome();
  // The source being edited: its index, or the list's length for a new one.
  const [editing, setEditing] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const total = sources.reduce((sum, s) => sum + s.amount, 0);
  const amount = parseAmount(text, currency);
  const trimmed = name.trim();

  const open = (index: number) => {
    const source = sources[index];
    setName(source?.name ?? "");
    setText(source ? typedAmount(source.amount) : "");
    setEditing(index);
  };
  const put = (list: Draft[]) =>
    save.mutate({ sources: list }, { onSuccess: () => setEditing(null) });
  const drafts: Draft[] = sources.map(({ name, amount }) => ({ name, amount }));

  if (editing !== null) {
    const isNew = editing >= sources.length;
    return (
      <Sheet
        isPresented={isPresented}
        onDismiss={onDismiss}
        title={isNew ? "Add income source" : (sources[editing]?.name ?? "")}
        subtitle="What it brings in each month"
        footer={
          <View style={styles.footer}>
            {save.error ? (
              <Text variant="bodySmall" tone="danger">
                {errorMessage(save.error)}
              </Text>
            ) : null}
            <Button
              label="Save"
              disabled={!trimmed || amount === null}
              loading={save.isPending}
              onPress={() => {
                if (amount === null) return;
                const next = [...drafts];
                next[editing] = { name: trimmed, amount };
                put(next);
              }}
              testID="income-save"
            />
            {isNew ? (
              <Button
                label="Cancel"
                variant="secondary"
                onPress={() => setEditing(null)}
              />
            ) : (
              <Button
                label="Remove"
                variant="danger"
                onPress={() => put(drafts.filter((_, i) => i !== editing))}
                testID="income-remove"
              />
            )}
          </View>
        }
      >
        <View style={styles.fields}>
          <TextField
            label="Name"
            placeholder="Salary"
            value={name}
            onChangeText={setName}
            maxLength={40}
            autoFocus={isNew}
            testID="income-name"
          />
          <AmountField
            label="Amount a month"
            value={text}
            onChangeText={setText}
            autoFocus={!isNew}
            error={
              text && amount === null
                ? "Enter an amount, like 50000"
                : undefined
            }
            testID="income-amount"
          />
        </View>
      </Sheet>
    );
  }

  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      title="Monthly income"
      footer={<Button label="Done" onPress={onDismiss} testID="income-done" />}
    >
      <ScrollView
        style={sheetScroll.view}
        contentContainerStyle={[styles.body, sheetScroll.content]}
      >
        <Amount
          amount={total}
          currency={currency}
          variant="displaySmall"
          style={styles.total}
        />
        {sources.length > 0 ? (
          <ListGroup>
            {sources.map((source, index) => (
              <ListRow
                key={source.id}
                title={source.name}
                trailing={
                  <Amount
                    amount={source.amount}
                    currency={currency}
                    variant="labelLarge"
                  />
                }
                accessory="chevron"
                onPress={() => open(index)}
                testID={`income-source-${index}`}
              />
            ))}
          </ListGroup>
        ) : (
          <Text variant="bodyMedium" tone="secondary" style={styles.total}>
            Add what comes in each month: a salary, a side gig, rent you
            collect.
          </Text>
        )}
        <Button
          label="Add income source"
          icon={Plus}
          variant="secondary"
          size="md"
          onPress={() => open(sources.length)}
          testID="income-add"
        />
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: space[4] },
  total: { textAlign: "center" },
  fields: { gap: space[3] },
  footer: { gap: space[2] },
});
