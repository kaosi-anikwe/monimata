// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { SupportedBank } from "@monimata/shared-types";
import { Plus } from "@untitledui/icons/Plus";
import { useMemo, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";

import { errorMessage } from "@/lib/api/errors";
import {
  IconTile,
  ListGroup,
  ListRow,
  SearchField,
  Sheet,
  SheetEnd,
  sheetScroll,
  Text,
  space,
  useTheme,
} from "@/ui";

import { useSupportedBanks } from "../api/accounts";
import { BankLogo } from "./BankLogo";

/** What the account form opens for. */
export type NewAccount =
  | { kind: "bank"; bank: SupportedBank }
  | { kind: "cash" }
  | { kind: "other"; institution: string };

type Props = {
  isPresented: boolean;
  onDismiss: () => void;
  onPick: (choice: NewAccount) => void;
};

/**
 * Add account (Figma 160:43742, 160:43922): the banks MoniMata reads,
 * then cash. A bank that isn't listed can still be added, as an account the
 * user updates themselves.
 */
export function AddAccountSheet({ isPresented, onDismiss, onPick }: Props) {
  const { colors } = useTheme();
  const banks = useSupportedBanks();
  const [query, setQuery] = useState("");
  const typed = query.trim();
  const shown = useMemo(
    () =>
      (banks.data ?? []).filter((b) =>
        b.name.toLowerCase().includes(typed.toLowerCase()),
      ),
    [banks.data, typed],
  );
  const pick = (choice: NewAccount) => {
    setQuery("");
    onPick(choice);
  };

  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      size="tall"
      title="Add account"
      testID="add-account-sheet"
    >
      <View style={styles.body}>
        <SearchField
          value={query}
          onChangeText={setQuery}
          placeholder="Search banks"
          autoCorrect={false}
          testID="add-account-search"
        />
        <ScrollView
          style={[styles.list, sheetScroll.view]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={[styles.listContent, sheetScroll.content]}
        >
          {!typed || "cash".includes(typed.toLowerCase()) ? (
            <ListGroup>
              <ListRow
                leading={<BankLogo institution="Cash" cash />}
                title="Cash"
                subtitle="Money in your wallet or at home"
                accessory="chevron"
                onPress={() => pick({ kind: "cash" })}
                testID="add-account-cash"
              />
            </ListGroup>
          ) : null}
          {shown.length > 0 || banks.isPending || banks.isError ? (
            <View style={styles.banks}>
              {shown.length > 0 ? (
                <ListGroup title="Banks">
                  {shown.map((bank) => (
                    <ListRow
                      key={bank.slug}
                      leading={
                        <BankLogo
                          logoUrl={bank.logo_url}
                          institution={bank.name}
                        />
                      }
                      title={bank.name}
                      accessory="chevron"
                      onPress={() => pick({ kind: "bank", bank })}
                      testID={`add-account-bank-${bank.slug}`}
                    />
                  ))}
                </ListGroup>
              ) : null}
              {banks.isPending ? (
                <ActivityIndicator
                  accessibilityLabel="Loading banks"
                  color={colors.text.secondary}
                />
              ) : banks.isError ? (
                <Text tone="secondary">{errorMessage(banks.error)}</Text>
              ) : (
                <Text variant="bodySmall" tone="secondary">
                  MoniMata reads the alert emails you forward from your bank. It
                  never sees your bank password.
                </Text>
              )}
            </View>
          ) : null}
          {typed && shown.length === 0 && !banks.isPending ? (
            <ListGroup>
              <ListRow
                leading={<IconTile icon={Plus} />}
                title={`Add “${typed}”`}
                subtitle="An account you update yourself"
                accessory="chevron"
                onPress={() => pick({ kind: "other", institution: typed })}
                testID="add-account-other"
              />
            </ListGroup>
          ) : null}
          <SheetEnd />
        </ScrollView>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, gap: space[3] },
  list: { flex: 1 },
  listContent: { gap: space[4] },
  banks: { gap: space[2] },
});
