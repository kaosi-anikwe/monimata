// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * A month of a plan's budget for tests: two groups with a funded (Rent,
 * with a monthly target and two moves), an underfunded, an empty, a hidden
 * and an overspent category, and a hidden group.
 */
import type { BudgetCategory, BudgetResponse } from "@monimata/shared-types";

export function category(
  id: string,
  name: string,
  figures: Partial<BudgetCategory>,
): BudgetCategory {
  const base = {
    id,
    name,
    emoji: "🏠",
    sort_order: 0,
    is_hidden: false,
    carried_over: 0,
    assigned: 0,
    activity: 0,
    required_this_month: null,
    target_amount: null,
    target_frequency: null,
    target_behavior: null,
    target_date: null,
    ...figures,
  };
  const available = base.carried_over + base.assigned + base.activity;
  // The API's parts for a category without a target.
  const funded = Math.max(0, base.carried_over + base.assigned);
  const spent = Math.min(Math.max(0, -base.activity), funded);
  return {
    ...base,
    available,
    progress: figures.progress ?? {
      spent,
      available: funded - spent,
      needed: 0,
      overspent: Math.max(0, -available),
    },
  };
}

export function budget(month: string, tbb = 12_000_000): BudgetResponse {
  return {
    month,
    tbb,
    // Internet & Data's need (Spotlight), and the month's spending.
    needed_this_month: 6_500_000,
    everyday: { category_ids: ["eating-out"], available: -4_000_000 },
    groups: [
      {
        id: "bills",
        name: "Bills",
        sort_order: 0,
        is_hidden: false,
        available: 250_000_000,
        categories: [
          category("rent", "Rent", {
            assigned: 250_000_000,
            required_this_month: 0,
            target_amount: 250_000_000,
            target_frequency: "monthly",
            target_behavior: "set_aside",
            cost_per_month: 250_000_000,
            moves: 2,
          }),
          category("internet", "Internet & Data", {
            assigned: 12_000_000,
            required_this_month: 6_500_000,
            progress: {
              spent: 0,
              available: 12_000_000,
              needed: 6_500_000,
              overspent: 0,
            },
          }),
          category("insurance", "Insurance", {}),
          category("old", "Old gym", { is_hidden: true }),
        ],
      },
      {
        id: "everyday",
        name: "Everyday",
        sort_order: 1,
        is_hidden: false,
        available: -4_000_000,
        categories: [
          category("eating-out", "Eating out", {
            assigned: 10_000_000,
            activity: -14_000_000,
          }),
        ],
      },
      {
        id: "archived",
        name: "Archived",
        sort_order: 2,
        is_hidden: true,
        available: 0,
        categories: [],
      },
    ],
  };
}
