// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * What the Plan lists: a filter view picks categories by how
 * they stand, and hidden categories, with every category of a hidden group,
 * gather in one Hidden group at the bottom. Every flag comes from the API.
 */
import type { BudgetCategory, BudgetGroup } from "@monimata/shared-types";

export type FilterView =
  "all" | "underfunded" | "overfunded" | "available" | "snoozed";

export const FILTER_VIEWS: readonly { id: FilterView; label: string }[] = [
  { id: "all", label: "All categories" },
  { id: "underfunded", label: "Underfunded" },
  { id: "overfunded", label: "Overfunded" },
  { id: "available", label: "Money available" },
  { id: "snoozed", label: "Snoozed" },
];

/** The id the Hidden group goes by in the collapsed-groups store. */
export const HIDDEN_GROUP_ID = "hidden";

export function inView(view: FilterView, category: BudgetCategory): boolean {
  switch (view) {
    case "all":
      return true;
    case "underfunded":
      return (category.required_this_month ?? 0) > 0;
    case "overfunded":
      return category.overfunded === true;
    case "available":
      return category.available > 0;
    case "snoozed":
      return category.snoozed === true;
  }
}

export type PlanSections = {
  /** Groups that aren't hidden, with their categories in the view. */
  groups: BudgetGroup[];
  /** Hidden categories, in their groups' order; only in the All view. */
  hidden: BudgetCategory[];
};

export function planSections(
  groups: readonly BudgetGroup[],
  view: FilterView,
): PlanSections {
  const shown: BudgetGroup[] = [];
  const hidden: BudgetCategory[] = [];
  for (const group of groups) {
    if (group.is_hidden) {
      hidden.push(...group.categories);
      continue;
    }
    const categories = group.categories.filter((c) => {
      if (c.is_hidden) {
        hidden.push(c);
        return false;
      }
      return inView(view, c);
    });
    // In a filter view an empty group says nothing; in All it's still a group.
    if (view === "all" || categories.length > 0) {
      shown.push({ ...group, categories });
    }
  }
  return { groups: shown, hidden: view === "all" ? hidden : [] };
}

/** How many visible categories each view would list. */
export function viewCounts(
  groups: readonly BudgetGroup[],
): Record<FilterView, number> {
  const counts = Object.fromEntries(
    FILTER_VIEWS.map((v) => [v.id, 0]),
  ) as Record<FilterView, number>;
  for (const group of groups) {
    if (group.is_hidden) continue;
    for (const c of group.categories) {
      if (c.is_hidden) continue;
      for (const { id } of FILTER_VIEWS) if (inView(id, c)) counts[id] += 1;
    }
  }
  return counts;
}

/** The Hidden group, drawn like any other group. */
export function hiddenGroup(categories: BudgetCategory[]): BudgetGroup {
  return {
    id: HIDDEN_GROUP_ID,
    name: "Hidden",
    sort_order: Number.MAX_SAFE_INTEGER,
    is_hidden: false,
    available: categories.reduce((sum, c) => sum + c.available, 0),
    categories,
  };
}
