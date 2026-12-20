/**
 * The plan currency picker, from "Your plan is ready" (Q74). Every currency
 * the API accepts, naira first, then by name; search matches the name, the
 * code or the symbol. Picking one closes the sheet. Changing it later
 * relabels the plan's amounts, it doesn't convert them.
 */
import { Check } from "@untitledui/icons/Check";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  CURRENCIES,
  DEFAULT_CURRENCY,
  flag,
  type Currency,
} from "@/lib/money/currencies";
import { Icon, layout, space, Text, TextField, useTheme } from "@/ui";

import { setPlanCurrency, useOnboarding } from "../store";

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

export function CurrencySheet() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const selected =
    useOnboarding((state) => state.planCurrency) ?? DEFAULT_CURRENCY;
  const [query, setQuery] = useState("");
  const shown = useMemo(
    () => ORDERED.filter((c) => matches(c, query)),
    [query],
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.background.sheet }]}>
      <View style={styles.header}>
        <Text variant="title3" accessibilityRole="header">
          Plan currency
        </Text>
        <Text tone="secondary">
          Amounts in your plan show in this currency.
        </Text>
        <TextField
          label="Search"
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
        />
      </View>
      <FlatList
        data={shown}
        keyExtractor={(c) => c.code}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingBottom: insets.bottom + space[4] }}
        ListEmptyComponent={
          <Text tone="secondary" style={styles.empty}>
            No currency matches “{query.trim()}”.
          </Text>
        }
        renderItem={({ item }) => (
          <CurrencyRow
            currency={item}
            selected={item.code === selected}
            onPress={() => {
              setPlanCurrency(item.code);
              router.back();
            }}
          />
        )}
      />
    </View>
  );
}

function CurrencyRow({
  currency: c,
  selected,
  onPress,
}: {
  currency: Currency;
  selected: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const detail = c.symbol === c.code ? c.code : `${c.symbol} ${c.code}`;
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={`${c.name}, ${c.code}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        pressed && { backgroundColor: colors.background.subtle },
      ]}
    >
      <FlagCircle currency={c} />
      <View style={styles.rowText}>
        <Text variant="bodyStrong">{c.name}</Text>
        <Text variant="caption" tone="secondary">
          {detail}
        </Text>
      </View>
      {selected ? (
        <Icon icon={Check} size="md" color={colors.text.positive} />
      ) : null}
    </Pressable>
  );
}

/** The currency's flag as an emoji in a 36 pt circle (Figma's flag tile). */
export function FlagCircle({ currency: c }: { currency: Currency }) {
  const { colors } = useTheme();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.flag, { backgroundColor: colors.background.subtle }]}
    >
      <Text style={styles.flagEmoji} allowFontScaling={false}>
        {flag(c)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    gap: space[2],
    paddingHorizontal: layout.screenPadding,
    paddingTop: space[6],
    paddingBottom: space[3],
  },
  empty: { textAlign: "center", padding: space[6] },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    minHeight: 56,
    paddingHorizontal: layout.screenPadding,
    paddingVertical: space[2],
  },
  rowText: { flex: 1, gap: space[0.5] },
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
