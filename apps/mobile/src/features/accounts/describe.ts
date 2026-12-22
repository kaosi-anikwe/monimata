import type { Account, AccountType } from "@monimata/shared-types";

export const TYPE_LABELS: Record<AccountType, string> = {
  savings: "Savings",
  current: "Current",
  cash: "Cash",
};

/** A row's second line: what kind of account, and anything to know. */
export function accountLine(account: Account): string {
  if (account.closed_at) return "Closed";
  const kind =
    account.account_type === "cash"
      ? "Cash"
      : `${TYPE_LABELS[account.account_type]} · ${account.institution}`;
  if (account.exclude_from_net_worth) return `${kind} · Not in net worth`;
  if (account.balance < 0) return `${kind} · Overdrawn`;
  return kind;
}
