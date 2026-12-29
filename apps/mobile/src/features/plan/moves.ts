// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Words for money moving: the snackbar after a change, and the rows of
 * Recent moves (Figma 107:24033). No category is Ready to Assign.
 */
import type { BudgetChange, BudgetMove } from "@monimata/shared-types";

import { formatMoney } from "@/lib/money/format";

export const READY_TO_ASSIGN = "Ready to Assign";

const nameOf = (ref: BudgetMove["from_category"]) =>
  ref?.name ?? READY_TO_ASSIGN;

/**
 * "Assigned ₦20,000.00 to Rent", "Moved ₦4,200.00 from Fitness to Eating out".
 * While amounts are hidden, "Assigned money to Rent".
 */
export function describeChange(
  change: BudgetChange,
  currency: string,
  hidden: boolean,
): string {
  const total = change.moves.reduce((sum, m) => sum + m.amount, 0);
  const money = hidden ? "money" : formatMoney(total, currency);
  const [first] = change.moves;
  if (!first) return "Nothing moved";
  if (change.kind === "cover") {
    const overspending = `${nameOf(first.to_category)}'s overspending`;
    return hidden
      ? `Covered ${overspending}`
      : `Covered ${money} of ${overspending}`;
  }
  if (change.moves.every((m) => !m.to_category)) {
    const from =
      change.moves.length > 1
        ? `${change.moves.length} categories`
        : nameOf(first.from_category);
    return `Moved ${money} from ${from} to ${READY_TO_ASSIGN}`;
  }
  if (change.moves.length > 1) {
    return `Assigned ${money} to ${change.moves.length} categories`;
  }
  if (!first.from_category)
    return `Assigned ${money} to ${nameOf(first.to_category)}`;
  return `Moved ${money} from ${nameOf(first.from_category)} to ${nameOf(first.to_category)}`;
}

/** After auto-assigning, which can also take money back. */
export function describeAutoAssign(
  total: number,
  count: number,
  currency: string,
  hidden: boolean,
): string {
  if (count === 0) return "Nothing to change";
  const money = hidden ? "money" : formatMoney(Math.abs(total), currency);
  const categories = `${count} ${count === 1 ? "category" : "categories"}`;
  return total < 0
    ? `Moved ${money} from ${categories} to ${READY_TO_ASSIGN}`
    : `Assigned ${money} to ${categories}`;
}

/** A Recent moves row: "From Fitness" over "Moved to Eating out". */
export function moveLines(move: BudgetMove): {
  title: string;
  subtitle: string;
} {
  const assigned = !move.from_category || !move.to_category;
  return {
    title: `From ${nameOf(move.from_category)}`,
    subtitle: `${assigned && move.to_category ? "Assigned" : "Moved"} to ${nameOf(move.to_category)}`,
  };
}
