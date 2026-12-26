// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/** Which transactions a report is about: the whole Plan's, unless narrowed. */
export type Scope = {
  accountIds: readonly string[];
  categoryIds: readonly string[];
  /** Money out without a category, alongside any `categoryIds`. */
  uncategorised: boolean;
  /** One merchant, as the API names it. */
  merchant?: string;
};

export const EVERYTHING: Scope = {
  accountIds: [],
  categoryIds: [],
  uncategorised: false,
};

/** Whether the user has filtered by category. */
export function hasCategories(scope: Scope): boolean {
  return scope.categoryIds.length > 0 || scope.uncategorised;
}

export function isNarrowed(scope: Scope): boolean {
  return (
    hasCategories(scope) ||
    scope.accountIds.length > 0 ||
    scope.merchant !== undefined
  );
}

/** The scope as the API's parameters. */
export function scopeQuery(scope: Scope) {
  return {
    account_id: scope.accountIds.length ? [...scope.accountIds] : undefined,
    category_id: scope.categoryIds.length ? [...scope.categoryIds] : undefined,
    uncategorised: scope.uncategorised || undefined,
    merchant: scope.merchant,
  };
}

/** "3 categories · Savings": what a filter keeps, in a line. */
export function describeScope(
  scope: Scope,
  categories: Map<string, { name: string }>,
  accounts: Map<string, string>,
): string {
  const parts = [
    some(
      [
        ...scope.categoryIds.map((id) => categories.get(id)?.name),
        ...(scope.uncategorised ? [NO_CATEGORY] : []),
      ],
      "categories",
    ),
    some(
      scope.accountIds.map((id) => accounts.get(id)),
      "accounts",
    ),
  ];
  return parts.filter(Boolean).join(" · ");
}

function some(names: (string | undefined)[], many: string): string | null {
  if (names.length === 0) return null;
  return names.length === 1 && names[0] ? names[0] : `${names.length} ${many}`;
}

/** Money out that hasn't been given a category. */
export const NO_CATEGORY = "No category";
