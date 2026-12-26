// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { BudgetCategory } from "@monimata/shared-types";

import { IconTile, ListGroup, ListRow, Sheet } from "@/ui";

import { OverspentPill } from "./OverspentPill";

/** Overspent categories (Figma 109:24545): choose one to cover. */
export function OverspentSheet({
  isPresented,
  onDismiss,
  categories,
  currency,
  onChoose,
}: {
  isPresented: boolean;
  onDismiss: () => void;
  /** The overspent ones. */
  categories: readonly BudgetCategory[];
  currency: string;
  onChoose: (categoryId: string) => void;
}) {
  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      title="Overspent categories"
      subtitle="Choose a category to cover its overspending."
      testID="overspent-sheet"
    >
      <ListGroup>
        {categories.map((c) => (
          <ListRow
            key={c.id}
            title={c.name}
            subtitle="Overspent"
            leading={<IconTile icon={c.emoji ?? "📁"} />}
            trailing={
              <OverspentPill amount={c.available} currency={currency} />
            }
            accessory="chevron"
            onPress={() => onChoose(c.id)}
            testID={`overspent-${c.id}`}
          />
        ))}
      </ListGroup>
    </Sheet>
  );
}
