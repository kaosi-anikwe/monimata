// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Stack, useRouter } from "expo-router";
import { ScrollView, StyleSheet, View } from "react-native";

import {
  EmptyState,
  ListGroup,
  Text,
  layout,
  space,
  stackHeader,
  useTheme,
} from "@/ui";

import { useAccounts } from "../api/accounts";
import { AccountRow } from "../components/AccountRow";

/** Closed accounts: kept with their history; each opens to Reopen. */
export function ClosedAccountsScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const closed = (useAccounts().data ?? []).filter((a) => a.closed_at);
  return (
    <View
      style={[styles.screen, { backgroundColor: colors.background.screen }]}
    >
      <Stack.Screen options={stackHeader(colors, "Closed accounts")} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
      >
        {closed.length === 0 ? (
          <EmptyState
            title="No closed accounts"
            body="Accounts you close stay here with their history."
          />
        ) : (
          <>
            <Text tone="secondary">
              Their transactions still count in past months. Open one to reopen
              it.
            </Text>
            <ListGroup>
              {closed.map((account) => (
                <AccountRow
                  key={account.id}
                  account={account}
                  currency={account.currency}
                  onPress={() =>
                    router.push({
                      pathname: "/account/[id]",
                      params: { id: account.id },
                    })
                  }
                />
              ))}
            </ListGroup>
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: layout.screenPadding, gap: space[4] },
});
