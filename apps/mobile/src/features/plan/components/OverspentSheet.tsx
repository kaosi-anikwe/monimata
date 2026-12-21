import type { BudgetCategory } from "@monimata/shared-types";

import { Emoji, ListGroup, ListRow, Sheet } from "@/ui";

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
            leading={<Emoji emoji={c.emoji ?? "📁"} box={40} />}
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
