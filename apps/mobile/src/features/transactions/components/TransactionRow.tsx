import type { Transaction } from "@monimata/shared-types";
import { useRouter } from "expo-router";

import { Amount, ListRow } from "@/ui";

import { kindOf } from "../describe";

type Props = {
  tx: Transaction;
  currency: string;
  /** Category names by id (`useCategoryNames`). */
  names: Map<string, string>;
  /** Said after the category, where rows come from several accounts. */
  account?: string;
  testID?: string;
};

/** A transaction in a list: what it was, its category, and its amount. */
export function TransactionRow({
  tx,
  currency,
  names,
  account,
  testID,
}: Props) {
  const router = useRouter();
  const kind = kindOf(tx, names);
  return (
    <ListRow
      title={tx.display_name || tx.narration}
      subtitle={account ? `${kind} · ${account}` : kind}
      trailing={
        <Amount
          amount={tx.amount}
          currency={currency}
          variant="bodyLarge"
          tone="signed"
          sign="always"
        />
      }
      onPress={() =>
        router.push({ pathname: "/transaction/[id]", params: { id: tx.id } })
      }
      testID={testID ?? `tx-${tx.id}`}
    />
  );
}
