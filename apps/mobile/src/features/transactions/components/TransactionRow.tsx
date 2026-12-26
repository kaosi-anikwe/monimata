// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Transaction } from "@monimata/shared-types";
import { ClockRewind } from "@untitledui/icons/ClockRewind";
import { CoinsStacked01 } from "@untitledui/icons/CoinsStacked01";
import { Dataflow03 } from "@untitledui/icons/Dataflow03";
import { HelpCircle } from "@untitledui/icons/HelpCircle";
import { SwitchHorizontal01 } from "@untitledui/icons/SwitchHorizontal01";
import { Tag01 } from "@untitledui/icons/Tag01";
import { useRouter } from "expo-router";

import type { CategoryLabel } from "@/features/plan";
import { Amount, ListItem, type ListPosition, type UntitledIcon } from "@/ui";

import { kindOf, type Kind } from "../describe";
import { useSpokenAmount } from "../hooks/useSpokenAmount";

type Props = {
  tx: Transaction;
  position: ListPosition;
  currency: string;
  /** Every category by id (`useCategoryLabels`). */
  categories: Map<string, CategoryLabel>;
  /** Said after the category, where rows come from several accounts. */
  account?: string;
  testID?: string;
};

const ICONS: Record<Exclude<Kind, "category">, UntitledIcon> = {
  before: ClockRewind,
  transfer: SwitchHorizontal01,
  split: Dataflow03,
  income: CoinsStacked01,
  review: HelpCircle,
};

/** What leads a row: its category's emoji, or an icon for the other kinds. */
export function kindIcon(
  kind: Kind,
  category?: CategoryLabel,
): UntitledIcon | string {
  return kind === "category" ? (category?.emoji ?? Tag01) : ICONS[kind];
}

/** A transaction in a list: what it was, its category, and its amount. */
export function TransactionRow({
  tx,
  position,
  currency,
  categories,
  account,
  testID,
}: Props) {
  const router = useRouter();
  const spoken = useSpokenAmount();
  const category = tx.category_id ? categories.get(tx.category_id) : undefined;
  const { kind, label } = kindOf(tx, category?.name);
  const title = tx.display_name || tx.narration;
  const line = account ? `${label} · ${account}` : label;
  // Heard, a question mark is easy to miss.
  const said =
    tx.predicted && kind === "category"
      ? `probably ${category?.name ?? "a category"}, to review`
      : label;
  return (
    <ListItem
      icon={kindIcon(kind, category)}
      position={position}
      title={title}
      supporting={line}
      accessibilityLabel={`${title}, ${spoken(tx.amount, currency)}, ${[said, account].filter(Boolean).join(" · ")}`}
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
