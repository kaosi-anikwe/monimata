// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * What needs the user this month: Spotlight's Needs attention
 * lists all of it; the Plan's banner shows the most urgent problem.
 */
import type {
  Account,
  BudgetCategory,
  BudgetResponse,
} from "@monimata/shared-types";

export type Attention = {
  /** Transactions waiting in Review: the figures below may change with them. */
  toReview: number;
  /** How far Ready to Assign is below zero: assigned more than there is. */
  overAssigned: number;
  overspent: BudgetCategory[];
  /** Categories that still need money this month, for a target or what repeats. */
  underfunded: BudgetCategory[];
  /** What the underfunded ones still need. */
  needed: number;
  snoozed: BudgetCategory[];
  /** Accounts whose forwarded alerts stopped: the plan is missing spending. */
  quiet: Account[];
};

/** A problem the Plan's banner can show, most urgent first. */
export type Alert =
  | { kind: "review"; count: number }
  | { kind: "overAssigned"; amount: number }
  | { kind: "overspent"; categories: BudgetCategory[] }
  | { kind: "quiet"; accounts: Account[] }
  | { kind: "underfunded"; count: number; needed: number };

/** Hidden categories and groups are left out, as on the Plan. */
export function attentionOf(
  budget: BudgetResponse,
  quiet: Account[] = [],
  toReview = 0,
): Attention {
  const shown = budget.groups
    .filter((g) => !g.is_hidden)
    .flatMap((g) => g.categories.filter((c) => !c.is_hidden));
  return {
    toReview,
    overAssigned: Math.max(0, -budget.tbb),
    overspent: shown.filter((c) => c.available < 0),
    underfunded: shown.filter(
      (c) => (c.required_this_month ?? 0) > 0 && c.available >= 0,
    ),
    needed: budget.needed_this_month ?? 0,
    snoozed: shown.filter((c) => c.snoozed),
    quiet,
  };
}

/**
 * What to deal with, most urgent first: transactions to review, since the rest
 * may come from a wrong Prediction, then assigning more than there is, then
 * overspending, then alerts that stopped (spending the plan can't see), then
 * categories short of money. Snoozing is a choice, not one.
 */
export function alertsOf(attention: Attention): Alert[] {
  const alerts: Alert[] = [];
  if (attention.toReview > 0) {
    alerts.push({ kind: "review", count: attention.toReview });
  }
  if (attention.overAssigned > 0) {
    alerts.push({ kind: "overAssigned", amount: attention.overAssigned });
  }
  if (attention.overspent.length > 0) {
    alerts.push({ kind: "overspent", categories: attention.overspent });
  }
  if (attention.quiet.length > 0) {
    alerts.push({ kind: "quiet", accounts: attention.quiet });
  }
  if (attention.underfunded.length > 0) {
    alerts.push({
      kind: "underfunded",
      count: attention.underfunded.length,
      needed: attention.needed,
    });
  }
  return alerts;
}

/** How many of Needs attention's rows an alert stands for. */
export function rowsOf(alert: Alert): number {
  if (alert.kind === "overspent") return alert.categories.length;
  if (alert.kind === "quiet") return alert.accounts.length;
  return 1;
}
