// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Account, ReviewCard } from "@monimata/shared-types";
import { ChevronRight } from "@untitledui/icons/ChevronRight";
import { DotsHorizontal } from "@untitledui/icons/DotsHorizontal";
import type { Ref } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type HostInstance,
} from "react-native";

import { dayLabel, timeLabel } from "@/lib/time/day";
import { Amount, Chip, Icon, ListGroup, ListRow, Text, space } from "@/ui";

import type { Answer } from "../api/review";
import type { Question } from "../questions";

type Props = {
  card: ReviewCard;
  question: Question;
  accounts: readonly Account[];
  currency: string;
  onAnswer: (answer: Answer) => void;
  /** Choosing any Category. */
  onChoose: () => void;
  onOpen: () => void;
  /** What a screen reader reads first: the transaction. */
  first?: Ref<HostInstance>;
};

/** One transaction in the deck: what it was, and what Review asks about it. */
export function CardContent({
  card,
  question,
  accounts,
  currency,
  onAnswer,
  onChoose,
  onOpen,
  first,
}: Props) {
  const { transaction: tx } = card;
  const when = new Date(tx.date);
  const accountOf = (id: string) => accounts.find((a) => a.id === id)?.name;
  const place = [
    `${dayLabel(when)}, ${timeLabel(when)}`,
    accountOf(tx.account_id),
  ]
    .filter(Boolean)
    .join(" · ");
  const words = tx.narration !== tx.display_name ? tx.narration : null;

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      testID={`review-card-${tx.id}`}
    >
      <Pressable
        ref={first}
        accessibilityRole="button"
        accessibilityHint="Opens the transaction"
        onPress={onOpen}
        style={({ pressed }) => [styles.what, pressed && styles.pressed]}
        testID="review-open"
      >
        <View style={styles.title}>
          <Text variant="titleLarge" style={styles.name}>
            {tx.display_name || tx.narration}
          </Text>
          <Icon icon={ChevronRight} size="md" tone="secondary" />
        </View>
        <Amount
          amount={tx.amount}
          currency={currency}
          variant="headlineMedium"
          tone="signed"
          sign="always"
        />
        <Text tone="secondary">{place}</Text>
        {words ? (
          <Text variant="bodyMedium" tone="secondary" numberOfLines={3}>
            {words}
          </Text>
        ) : null}
        {tx.memo ? <Text variant="bodyMedium">{tx.memo}</Text> : null}
      </Pressable>

      <View style={styles.question}>
        <Text variant="titleMedium" accessibilityRole="header">
          {question.ask}
        </Text>
        {question.detail ? (
          <Text variant="bodyMedium" tone="secondary">
            {question.detail}
          </Text>
        ) : null}
      </View>

      {question.others.length > 0 ? (
        <ListGroup>
          {question.others.map(({ tx: other, answer }) => {
            const at = new Date(other.date);
            return (
              <ListRow
                key={other.id}
                title={other.display_name || other.narration}
                subtitle={[
                  `${dayLabel(at)}, ${timeLabel(at)}`,
                  accountOf(other.account_id),
                ]
                  .filter(Boolean)
                  .join(" · ")}
                trailing={
                  <Amount
                    amount={other.amount}
                    currency={currency}
                    tone="signed"
                    sign="always"
                  />
                }
                onPress={
                  answer && question.others.length > 1
                    ? () => onAnswer(answer)
                    : undefined
                }
                testID={`review-other-${other.id}`}
              />
            );
          })}
        </ListGroup>
      ) : null}

      {question.canChoose &&
      (question.yes || question.categories.length > 0) ? (
        <View style={styles.chips}>
          {question.categories.map((category) => (
            <Chip
              key={category.id}
              label={category.name}
              emoji={category.emoji ?? undefined}
              selected={false}
              onPress={() =>
                onAnswer({
                  kind: "categorise",
                  ids: [tx.id],
                  categoryId: category.id,
                })
              }
              testID={`review-suggestion-${category.id}`}
            />
          ))}
          {/* With nothing to confirm, the button below the deck chooses. */}
          {question.yes ? (
            <Chip
              label="Another category"
              icon={DotsHorizontal}
              selected={false}
              onPress={onChoose}
              testID="review-choose"
            />
          ) : null}
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space[6], gap: space[6] },
  what: { gap: space[1] },
  title: { flexDirection: "row", alignItems: "center", gap: space[2] },
  name: { flex: 1 },
  question: { gap: space[1] },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space[3] },
  pressed: { opacity: 0.6 },
});
