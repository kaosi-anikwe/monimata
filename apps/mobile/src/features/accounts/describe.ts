// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type {
  Account,
  AccountType,
  HeldAlertGroup,
} from "@monimata/shared-types";

import { agoLabel } from "@/lib/time/day";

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

/** How an account's forwarded alerts are doing, in words. */
export function alertLine(
  account: Account,
  now = new Date(),
): { text: string; problem: boolean } | null {
  const alerts = account.alerts;
  if (!alerts || account.closed_at) return null;
  switch (alerts.state) {
    case "not_set_up":
      return { text: "Alerts not set up", problem: true };
    case "waiting":
      return { text: "Waiting for its first alert", problem: false };
    case "quiet":
      return {
        text: `No alerts for ${alerts.quiet_days ?? 0} days`,
        problem: true,
      };
    case "working":
      return {
        text: alerts.last_alert_at
          ? `Last alert ${agoLabel(new Date(alerts.last_alert_at), now)}`
          : "Alerts working",
        problem: false,
      };
  }
}

/** What a group of held alerts is for: "OPay ••4321", or the closed account. */
export function heldTitle(group: HeldAlertGroup): string {
  const closed = group.reason === "closed" ? group.accounts?.[0] : undefined;
  if (closed) return closed.name;
  return group.account_last4
    ? `${group.bank_name} ••${group.account_last4}`
    : `${group.bank_name} account`;
}

/** An account alerts could be for: "OPay ••4321". Two at one bank can have the
 * same name. */
export function choiceName(
  account: NonNullable<HeldAlertGroup["accounts"]>[number],
): string {
  return account.last4 ? `${account.name} ••${account.last4}` : account.name;
}

/** A held group's second line. */
export function heldLine(group: HeldAlertGroup): string {
  const count = `${group.count} ${group.count === 1 ? "alert" : "alerts"}`;
  if (group.reason === "ambiguous") return `Which account? · ${count}`;
  if (group.reason === "closed") return `Closed · ${count}`;
  return `Not added yet · ${count}`;
}
