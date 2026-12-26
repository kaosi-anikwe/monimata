// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The order Reorder edits: every group with every one of its
 * categories, as the API's bulk order route takes it. Hidden groups and
 * categories aren't shown there; they keep their order after the rest.
 */
import type { BudgetGroup, CategoryLayout } from "@monimata/shared-types";

import { moved } from "@/ui";

export type DraftCategory = {
  id: string;
  name: string;
  emoji: string | null;
  hidden: boolean;
};
export type DraftGroup = {
  id: string;
  name: string;
  hidden: boolean;
  categories: DraftCategory[];
};

export function draftOf(groups: readonly BudgetGroup[]): DraftGroup[] {
  return groups.map((g) => ({
    id: g.id,
    name: g.name,
    hidden: g.is_hidden,
    categories: g.categories.map((c) => ({
      id: c.id,
      name: c.name,
      emoji: c.emoji ?? null,
      hidden: c.is_hidden,
    })),
  }));
}

/** Move one of the shown items; hidden ones keep their order after them. */
function moveShown<T extends { hidden: boolean }>(
  items: readonly T[],
  from: number,
  to: number,
): T[] {
  const shown = items.filter((i) => !i.hidden);
  return [...moved(shown, from, to), ...items.filter((i) => i.hidden)];
}

export function moveGroup(
  draft: readonly DraftGroup[],
  from: number,
  to: number,
): DraftGroup[] {
  return moveShown(draft, from, to);
}

export function moveCategory(
  draft: readonly DraftGroup[],
  groupId: string,
  from: number,
  to: number,
): DraftGroup[] {
  return draft.map((g) =>
    g.id === groupId
      ? { ...g, categories: moveShown(g.categories, from, to) }
      : g,
  );
}

export function layoutOf(draft: readonly DraftGroup[]): CategoryLayout {
  return {
    groups: draft.map((g) => ({
      id: g.id,
      category_ids: g.categories.map((c) => c.id),
    })),
  };
}
