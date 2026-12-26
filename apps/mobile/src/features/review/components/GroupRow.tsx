// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { ReviewGroup } from "@monimata/shared-types";
import { Check } from "@untitledui/icons/Check";
import { Plus } from "@untitledui/icons/Plus";
import { Tag01 } from "@untitledui/icons/Tag01";
import { Pressable, StyleSheet, View } from "react-native";

import { useSpokenAmount } from "@/features/transactions/hooks/useSpokenAmount";
import {
  Amount,
  Emoji,
  Icon,
  IconButton,
  Text,
  listItemShape,
  radius,
  space,
  useStacked,
  useTheme,
  type ListPosition,
} from "@/ui";

import { yesFor, type Choice } from "../questions";

type Props = {
  group: ReviewGroup;
  position: ListPosition;
  currency: string;
  /** Shows its transactions. */
  onOpen: () => void;
  onAnswer: (choice: Choice) => void;
  /** Nothing is predicted: choose the Category. */
  onChoose: () => void;
};

const LEADING = 40;

/**
 * One Merchant's transactions, and a button that settles them all: a tick for
 * the Prediction, a plus to add the Category they need, or a tag to choose
 * one. The rest of the row shows them.
 */
export function GroupRow({
  group,
  position,
  currency,
  onOpen,
  onAnswer,
  onChoose,
}: Props) {
  const { colors } = useTheme();
  const spoken = useSpokenAmount();
  const stacked = useStacked();
  const ids = group.transactions.map((t) => t.id);
  const yes = yesFor(group, ids);
  const count = ids.length;
  const label = group.category
    ? `${group.category.name}?`
    : group.add
      ? `Add ${group.add.name}?`
      : "No category yet";
  const emoji = group.category?.emoji ?? group.add?.emoji;
  const lines = stacked ? undefined : 1;

  return (
    <View
      style={[
        styles.row,
        { backgroundColor: colors.background.container },
        listItemShape(position),
      ]}
      testID={`review-group-${group.name}`}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${group.name}, ${count === 1 ? "1 transaction" : `${count} transactions`}, ${spoken(group.total, currency)}, ${label}`}
        accessibilityHint="Shows them"
        onPress={onOpen}
        style={({ pressed }) => [styles.body, pressed && styles.pressed]}
        testID={`review-group-${group.name}-open`}
      >
        <View
          style={[
            styles.leading,
            { backgroundColor: colors.background.screen },
          ]}
        >
          {emoji ? (
            <Emoji emoji={emoji} box={LEADING} size={20} />
          ) : (
            <Icon icon={Tag01} size="md" tone="secondary" />
          )}
        </View>
        <View style={styles.text}>
          <Text variant="bodyLarge" numberOfLines={lines}>
            {group.name}
          </Text>
          <Text variant="bodyMedium" tone="secondary" numberOfLines={lines}>
            {label}
          </Text>
          <Text variant="bodyMedium" tone="secondary" numberOfLines={lines}>
            {count} for{" "}
            <Amount
              amount={group.total}
              currency={currency}
              variant="bodyMedium"
              tone="secondary"
            />
          </Text>
        </View>
      </Pressable>
      <IconButton
        icon={group.category ? Check : group.add ? Plus : Tag01}
        accessibilityLabel={
          yes
            ? `${yes.label} for ${group.name}`
            : `Choose a category for ${group.name}`
        }
        tone={yes ? "onAccent" : "primary"}
        onPress={() => (yes ? onAnswer(yes) : onChoose())}
        style={[
          styles.button,
          yes
            ? {
                backgroundColor: colors.accent.lime,
                borderColor: colors.accent.lime,
              }
            : null,
        ]}
        testID={`review-group-${group.name}-yes`}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 88,
    paddingRight: space[3],
    borderCurve: "continuous",
  },
  body: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: space[4],
    paddingLeft: space[4],
    paddingRight: space[3],
    paddingVertical: space[3],
  },
  leading: {
    width: LEADING,
    height: LEADING,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  text: { flex: 1, gap: space[0.5] },
  // Material's least touch target.
  button: { width: 48, height: 48 },
  pressed: { opacity: 0.6 },
});
