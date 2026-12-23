import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";

import { useCategoryNames } from "@/features/plan";
import { useSession } from "@/lib/auth/session";
import { Amount, ListGroup, ListRow, Text, motion, space } from "@/ui";

import { usePlanAccounts } from "../api/transactions";
import { NEW_CASH } from "../entry";
import { useWaiting, type Waiting } from "../waiting";

type Props = {
  /** Only what's in this account. */
  accountId?: string;
  /** In a card, as account detail shows its days. */
  framed?: boolean;
};

/**
 * What was added without a connection and hasn't reached MoniMata, above the
 * transactions it will join. A tap changes or deletes it.
 */
export function WaitingList({ accountId, framed = false }: Props) {
  const planId = useSession((state) => state.planId);
  const items = useWaiting((state) => state.items).filter(
    ({ entry, planId: its }) =>
      its === planId &&
      (!accountId ||
        entry.accountId === accountId ||
        entry.toAccountId === accountId),
  );
  if (items.length === 0) return null;
  const rows = items.map((item) => (
    <WaitingRow key={item.id} item={item} accountId={accountId} />
  ));
  return (
    <Animated.View
      entering={FadeIn.duration(motion.duration.base)}
      exiting={FadeOut.duration(motion.duration.fast)}
      style={styles.list}
      testID="waiting"
    >
      <View>
        <Text variant="labelLarge" tone="secondary" accessibilityRole="header">
          Waiting to send
        </Text>
        <Text variant="bodySmall" tone="secondary">
          Not counted until they&apos;re sent.
        </Text>
      </View>
      {framed ? <ListGroup>{rows}</ListGroup> : <View>{rows}</View>}
    </Animated.View>
  );
}

function WaitingRow({
  item,
  accountId,
}: {
  item: Waiting;
  accountId?: string;
}) {
  const router = useRouter();
  const names = useCategoryNames();
  const accounts = usePlanAccounts();
  const sending = useWaiting((state) => state.sending === item.id);
  const { entry } = item;
  const accountName = (id: string | null) =>
    id === NEW_CASH
      ? "Cash"
      : (accounts.data?.find((a) => a.id === id)?.name ?? "another account");

  const arriving =
    entry.way === "transfer" && !!accountId && entry.toAccountId === accountId;
  const category = entry.categoryId ? names.get(entry.categoryId) : undefined;
  const kind =
    entry.way === "transfer"
      ? "Transfer"
      : entry.splits
        ? "Split"
        : (category ?? (entry.way === "in" ? "Ready to Assign" : "To review"));
  const title =
    entry.way === "transfer"
      ? arriving
        ? `Transfer from ${accountName(entry.accountId)}`
        : `Transfer to ${accountName(entry.toAccountId)}`
      : entry.description ||
        category ||
        (entry.way === "in" ? "Money in" : "Money out");
  const line = sending
    ? "Sending…"
    : item.problem
      ? `Couldn't send. ${item.problem}`
      : accountId
        ? kind
        : `${kind} · ${accountName(entry.accountId)}`;
  return (
    <ListRow
      title={title}
      subtitle={
        <Text
          variant="bodyMedium"
          tone={item.problem && !sending ? "danger" : "secondary"}
        >
          {line}
        </Text>
      }
      accessibilityLabel={`${title}, ${line}`}
      trailing={
        <Amount
          amount={entry.way === "in" || arriving ? entry.amount : -entry.amount}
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

const styles = StyleSheet.create({ list: { gap: space[2] } });
