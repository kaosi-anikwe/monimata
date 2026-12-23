/** What the snackbar says once a transaction is saved. */
import type { TransactionDetail } from "@monimata/shared-types";
import type { QueryClient } from "@tanstack/react-query";

import { budgetQuery } from "@/features/plan/api/budget";
import { currentMonth } from "@/features/plan/month";
import { formatMoney } from "@/lib/money/format";
import { useAmountsHidden } from "@/lib/preferences/amounts";

type Category = { name: string; available: number };

/** The category as the Plan has it after the save, or null if it can't be read. */
export async function categoryNow(
  queryClient: QueryClient,
  planId: string,
  categoryId: string,
): Promise<Category | null> {
  try {
    const budget = await queryClient.fetchQuery({
      ...budgetQuery(planId, currentMonth()),
      staleTime: 0,
    });
    return (
      budget.groups
        .flatMap((g) => g.categories)
        .find((c) => c.id === categoryId) ?? null
    );
  } catch {
    return null;
  }
}

/** "₦10,000.00 spent. Groceries has ₦35,000.00 left." */
export function addedMessage(
  tx: TransactionDetail,
  currency: string,
  { category, to }: { category?: Category | null; to?: string } = {},
): string {
  const hidden = useAmountsHidden.getState().hidden;
  const money = (amount: number) => formatMoney(Math.abs(amount), currency);
  const size = hidden ? null : money(tx.amount);
  if (tx.transfer_id) {
    return `${size ?? "Money"} moved${to ? ` to ${to}` : ""}.`;
  }
  const first = `${size ?? "Money"} ${tx.type === "debit" ? "spent" : "received"}.`;
  if (tx.is_split) return first;
  if (!tx.category_id) {
    return tx.type === "debit"
      ? `${first} It's waiting in Review.`
      : `${first} It's in Ready to Assign.`;
  }
  if (!category) return first;
  if (hidden) return `${first} It's in ${category.name}.`;
  return category.available < 0
    ? `${first} ${category.name} is ${money(category.available)} over.`
    : `${first} ${category.name} has ${money(category.available)} left.`;
}
