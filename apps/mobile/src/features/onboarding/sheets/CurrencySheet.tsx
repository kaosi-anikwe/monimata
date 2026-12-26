// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * A currency picker: the plan's currency on "Your plan is ready", an
 * account's on Add account. Every currency the API accepts, naira
 * first, then by name; search matches the name, the code or the symbol.
 * Picking one closes the sheet.
 */
import { useMemo, useState } from "react";
import { FlatList, StyleSheet, View } from "react-native";

import {
  CURRENCIES,
  DEFAULT_CURRENCY,
  flag,
  type Currency,
} from "@/lib/money/currencies";
import {
  ListRow,
  positionOf,
  Sheet,
  SheetEnd,
  sheetScroll,
  space,
  Text,
  TextField,
  useLeadingTile,
  useTheme,
} from "@/ui";

/** Naira first (MoniMata's home), then A to Z by name. */
const ORDERED: readonly Currency[] = [
  ...CURRENCIES.filter((c) => c.code === DEFAULT_CURRENCY),
  ...CURRENCIES.filter((c) => c.code !== DEFAULT_CURRENCY).sort((a, b) =>
    a.name.localeCompare(b.name),
  ),
];

function matches(c: Currency, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return (
    c.name.toLowerCase().includes(q) ||
    c.code.toLowerCase().includes(q) ||
    c.symbol.toLowerCase() === q
  );
}

export function CurrencySheet({
  isPresented,
  onDismiss,
  selected,
  onPick,
  title = "Plan currency",
  subtitle = "Amounts in your plan show in this currency.",
}: {
  isPresented: boolean;
  onDismiss: () => void;
  selected: string;
  onPick: (code: string) => void;
  title?: string;
  subtitle?: string;
}) {
  const [query, setQuery] = useState("");
  const shown = useMemo(
    () => ORDERED.filter((c) => matches(c, query)),
    [query],
  );

  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      size="tall"
      title={title}
      subtitle={subtitle}
    >
      <View style={styles.body}>
        <TextField
          label="Search"
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
        />
        <FlatList
          style={[styles.list, sheetScroll.view]}
          contentContainerStyle={sheetScroll.content}
          data={shown}
          keyExtractor={(c) => c.code}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          ListFooterComponent={SheetEnd}
          ListEmptyComponent={
            <Text tone="secondary" style={styles.empty}>
              No currency matches “{query.trim()}”.
            </Text>
          }
          renderItem={({ item, index }) => (
            <ListRow
              position={positionOf(index, shown.length)}
              leading={<FlagCircle currency={item} />}
              title={item.name}
              subtitle={
                item.symbol === item.code
                  ? item.code
                  : `${item.symbol} ${item.code}`
              }
              accessory={item.code === selected ? "check" : undefined}
              accessibilityLabel={`${item.name}, ${item.code}`}
              onPress={() => {
                onPick(item.code);
                setQuery("");
                onDismiss();
              }}
            />
          )}
        />
      </View>
    </Sheet>
  );
}

/** The currency's flag as an emoji in a circle: 36 (Figma's flag tile), 40 in a row. */
export function FlagCircle({ currency: c }: { currency: Currency }) {
  const { colors } = useTheme();
  const inRow = useLeadingTile();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.flag,
        { backgroundColor: colors.background.subtle },
        inRow,
      ]}
    >
      <Text style={styles.flagEmoji} allowFontScaling={false}>
        {flag(c)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, gap: space[3] },
  list: { flex: 1 },
  empty: { textAlign: "center", padding: space[6] },
  flag: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  flagEmoji: { fontSize: 22, lineHeight: 28 },
});
