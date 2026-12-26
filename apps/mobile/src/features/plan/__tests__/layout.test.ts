// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { budget } from "@/test/budget";

import { draftOf, layoutOf, moveCategory, moveGroup } from "../layout";

const draft = draftOf(budget("2026-12").groups);

test("moving a shown category keeps hidden ones after the rest", () => {
  // Bills shows Rent, Internet & Data, Insurance; Old gym is hidden.
  const next = moveCategory(draft, "bills", 2, 0);
  expect(next[0]!.categories.map((c) => c.id)).toEqual([
    "insurance",
    "rent",
    "internet",
    "old",
  ]);
  expect(next[1]).toBe(draft[1]);
});

test("moving a group keeps hidden groups last", () => {
  const next = moveGroup(draft, 1, 0);
  expect(next.map((g) => g.id)).toEqual(["everyday", "bills", "archived"]);
});

test("the layout lists every group and category", () => {
  expect(layoutOf(draft)).toEqual({
    groups: [
      { id: "bills", category_ids: ["rent", "internet", "insurance", "old"] },
      { id: "everyday", category_ids: ["eating-out"] },
      { id: "archived", category_ids: [] },
    ],
  });
});
