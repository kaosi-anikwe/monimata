// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * What a report's row opens: whose spending, and where the report was. It goes
 * to the next screen as search params.
 */
import type { Month } from "@/features/plan/month";

import { RANGES, type Range } from "./periods";
import type { Scope } from "./scope";

export type Subject = {
  /** Missing from a link that doesn't say. */
  name?: string;
  scope: Scope;
  range: Range;
  /** The month on show; null for all of them. */
  month: Month | null;
};

export type SubjectParams = {
  name?: string;
  range?: string;
  month?: string;
  /** Ids, with commas between. */
  accounts?: string;
  categories?: string;
  uncategorised?: string;
  merchant?: string;
};

export function paramsOf({
  name,
  scope,
  range,
  month,
}: Subject): SubjectParams {
  return {
    name,
    range,
    month: month ?? undefined,
    accounts: scope.accountIds.join(",") || undefined,
    categories: scope.categoryIds.join(",") || undefined,
    uncategorised: scope.uncategorised ? "1" : undefined,
    merchant: scope.merchant,
  };
}

export function subjectOf(params: SubjectParams): Subject {
  const ids = (list: string | undefined) => list?.split(",") ?? [];
  return {
    name: params.name,
    range: RANGES.find((r) => r.value === params.range)?.value ?? "6",
    month: params.month ?? null,
    scope: {
      accountIds: ids(params.accounts),
      categoryIds: ids(params.categories),
      uncategorised: params.uncategorised === "1",
      merchant: params.merchant,
    },
  };
}
