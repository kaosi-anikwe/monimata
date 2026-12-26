// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Account, ReviewGroup } from "@monimata/shared-types";
import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";

import { dayLabel } from "@/lib/time/day";
import { useMoneyText } from "@/lib/money/useMoneyText";
import { Button, OptionRow, Sheet, space } from "@/ui";

import { yesFor, type Choice } from "../questions";

type Props = {
  group: ReviewGroup | null;
  isPresented: boolean;
  onDismiss: () => void;
  accounts: readonly Account[];
  currency: string;
  onAnswer: (choice: Choice) => void;
  /** Choosing another Category for the ticked ones. */
  onChoose: (ids: string[]) => void;
};

/**
 * One Merchant's transactions, all ticked: unticking one leaves it for later.
 * Give it a new `key` for each opening.
 */
export function GroupSheet({
  group,
  isPresented,
  onDismiss,
  accounts,
  currency,
  onAnswer,
  onChoose,
}: Props) {
  const money = useMoneyText(currency);
  const [left, setLeft] = useState<readonly string[]>([]);
  if (!group) return null;
  const ids = group.transactions
    .map((t) => t.id)
    .filter((id) => !left.includes(id));
  const one = group.transactions.length === 1;
  const yes = yesFor(group, ids);
  const toggle = (id: string) =>
    setLeft((now) =>
      now.includes(id) ? now.filter((x) => x !== id) : [...now, id],
    );

  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      title={group.name}
      subtitle={
        group.category
          ? `MoniMata thinks ${one ? "this is" : "these are"} ${group.category.name}.`
          : group.add
            ? `Your plan has no ${group.add.name} category yet.`
            : `Where ${one ? "does this" : "do these"} belong?`
      }
      size="tall"
      footer={
        <View style={styles.footer}>
          {yes ? (
            <Button
              label={yes.label}
              disabled={ids.length === 0}
              onPress={() => {
                onAnswer(yes);
                onDismiss();
              }}
              testID="group-yes"
            />
          ) : null}
          <Button
            label={yes ? "Another category" : "Choose a category"}
            variant={yes ? "secondary" : "primary"}
            disabled={ids.length === 0}
            onPress={() => onChoose(ids)}
            testID="group-choose"
          />
        </View>
      }
      testID="group-sheet"
    >
      <ScrollView style={styles.scroll} contentContainerStyle={styles.list}>
        {group.transactions.map((tx) => {
          const account = accounts.find((a) => a.id === tx.account_id)?.name;
          const day = dayLabel(new Date(tx.date));
          const where = account ? `${day} · ${account}` : day;
          const size = Math.abs(tx.amount);
          return (
            <OptionRow
              key={tx.id}
              label={money.shown(size)}
              description={where}
              accessibilityLabel={`${money.spoken(size)}, ${where}`}
              selected={!left.includes(tx.id)}
              onPress={() => toggle(tx.id)}
              testID={`group-tx-${tx.id}`}
            />
          );
        })}
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  list: { gap: space[2], paddingBottom: space[4] },
  footer: { gap: space[2] },
});
