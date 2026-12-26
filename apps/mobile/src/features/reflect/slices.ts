// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { ReportRow } from "@monimata/shared-types";

import { NO_CATEGORY } from "./scope";

/** One part of the spending bar: a category, or the rest of them. */
export type Slice = {
  key: string;
  name: string;
  /** Of what was spent, 0–1. */
  share: number;
};

/** Categories with a part of their own before the rest share one. */
const OWN = 4;

/**
 * How spending splits between categories, largest first. One that got back
 * more than it spent has no part in it.
 */
export function slicesOf(rows: readonly ReportRow[]): Slice[] {
  const spent = rows.filter((row) => row.share > 0);
  // A "1 other" would hide the only name there's room for.
  const own = spent.length > OWN + 1 ? spent.slice(0, OWN) : spent;
  const rest = spent.slice(own.length);
  return [
    ...own.map((row) => ({
      key: row.category_id ?? "none",
      name: row.name ?? NO_CATEGORY,
      share: row.share,
    })),
    ...(rest.length > 0
      ? [
          {
            key: "others",
            name: `${rest.length} others`,
            share: rest.reduce((sum, row) => sum + row.share, 0),
          },
        ]
      : []),
  ];
}

/** "61%", or "Under 1%" for a share that would round to nothing. */
export function percent(share: number): string {
  const rounded = Math.round(share * 100);
  return rounded === 0 && share > 0 ? "Under 1%" : `${rounded}%`;
}
