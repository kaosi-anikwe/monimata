// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";

import { useCategoryLabels } from "@/features/plan";
import { useSession } from "@/lib/auth/session";
import {
  Amount,
  LIST_GAP,
  ListItem,
  ListSubheader,
  Text,
  motion,
  positionOf,
  space,
  type ListPosition,
} from "@/ui";

import { usePlanAccounts } from "../api/transactions";
import type { Kind } from "../describe";
import { NEW_CASH } from "../entry";
import { useSpokenAmount } from "../hooks/useSpokenAmount";
import { useWaiting, type Waiting } from "../waiting";
import { kindIcon } from "./TransactionRow";

type Props = {
  /** Only what's in this account. */
  accountId?: string;
};

/**
 * What was added without a connection and hasn't reached MoniMata, above the
 * transactions it will join. A tap changes or deletes it.
 */
export function WaitingList({ accountId }: Props) {
  const planId = useSession((state) => state.planId);
  const items = useWaiting((state) => state.items).filter(
    ({ entry, planId: its }) =>
      its === planId &&
      (!accountId ||
        entry.accountId === accountId ||
        entry.toAccountId === accountId),
  );
  if (items.length === 0) return null;
  return (
    <Animated.View
      entering={FadeIn.duration(motion.duration.base)}
      exiting={FadeOut.duration(motion.duration.fast)}
      style={styles.list}
      testID="waiting"
    >
      <View style={styles.heading}>
        <ListSubheader style={styles.title}>Waiting to send</ListSubheader>
        <Text variant="bodySmall" tone="secondary">
          Not counted until they&apos;re sent.
        </Text>
      </View>
      {items.map((item, i) => (
        <WaitingRow
          key={item.id}
          item={item}
          position={positionOf(i, items.length)}
          accountId={accountId}
        />
      ))}
    </Animated.View>
  );
}

function WaitingRow({
  item,
  position,
  accountId,
}: {
  item: Waiting;
  position: ListPosition;
  accountId?: string;
}) {
  const router = useRouter();
  const categories = useCategoryLabels();
  const spoken = useSpokenAmount();
  const accounts = usePlanAccounts();
  const sending = useWaiting((state) => state.sending === item.id);
  const { entry } = item;
  const accountName = (id: string | null) =>
    id === NEW_CASH
      ? "Cash"
      : (accounts.data?.find((a) => a.id === id)?.name ?? "another account");

  const arriving =
    entry.way === "transfer" && !!accountId && entry.toAccountId === accountId;
  const category = entry.categoryId
    ? categories.get(entry.categoryId)
    : undefined;
  const kind: Kind =
    entry.way === "transfer"
      ? "transfer"
      : entry.splits
        ? "split"
        : category
          ? "category"
          : entry.way === "in"
            ? "income"
            : "review";
  const label = category?.name ?? LABELS[kind];
  const title =
    entry.way === "transfer"
      ? arriving
        ? `Transfer from ${accountName(entry.accountId)}`
        : `Transfer to ${accountName(entry.toAccountId)}`
      : entry.description ||
        category?.name ||
        (entry.way === "in" ? "Money in" : "Money out");
  const line = sending
    ? "Sending…"
    : item.problem
      ? `Couldn't send. ${item.problem}`
      : accountId
        ? label
        : `${label} · ${accountName(entry.accountId)}`;
  const amount = entry.way === "in" || arriving ? entry.amount : -entry.amount;
  return (
    <ListItem
      icon={kindIcon(kind, category)}
      position={position}
      title={title}
      supporting={line}
      supportingTone={item.problem && !sending ? "danger" : "secondary"}
      // What went wrong is worth a second line.
      supportingLines={item.problem && !sending ? 2 : 1}
      accessibilityLabel={`${title}, ${spoken(amount, item.currency)}, ${line}`}
      trailing={
        <Amount
          amount={amount}
          currency={item.currency}
          variant="bodyLarge"
          tone="secondary"
          sign="always"
        />
      }
      onPress={
        sending
          ? undefined
          : () =>
              router.push({
                pathname: "/add-transaction",
                params: { waiting: item.id },
              })
      }
      testID={`waiting-${item.id}`}
    />
  );
}

const LABELS: Record<Kind, string> = {
  before: "",
  transfer: "Transfer",
  split: "Split",
  category: "Category",
  income: "Ready to Assign",
  review: "To review",
};

const styles = StyleSheet.create({
  list: { gap: LIST_GAP },
  heading: { paddingBottom: space[2] },
  title: { paddingBottom: 0 },
});
