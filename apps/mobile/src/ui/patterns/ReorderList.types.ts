// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

export type ReorderItem = {
  id: string;
  label: string;
  /** Shown before the label. */
  emoji?: string | null;
};

export type ReorderSection = {
  id: string;
  /** Shown above the section's rows ("Bills"). */
  title?: string;
  items: readonly ReorderItem[];
};

export type ReorderListProps = {
  sections: readonly ReorderSection[];
  /** An item moved within its section, from one index to another. */
  onMove: (sectionId: string, from: number, to: number) => void;
  testID?: string;
};

/** The array with the item at `from` moved to `to`. */
export function moved<T>(items: readonly T[], from: number, to: number): T[] {
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item!);
  return next;
}
