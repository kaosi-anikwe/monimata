// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { HeldAlertGroup } from "@monimata/shared-types";
import { Plus } from "@untitledui/icons/Plus";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import Animated, { LinearTransition } from "react-native-reanimated";

import { DevLinks } from "@/features/dev-gallery/DevLinks";
import { ANY_HELD } from "@/features/nudges/destination";
import { AddTransactionButton } from "@/features/transactions/components/AddTransactionButton";
import { errorMessage } from "@/lib/api/errors";
import { usePlanCurrency } from "@/lib/plan/currentPlan";
import { useOnline } from "@/lib/query/online";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FAB_CLEARANCE,
  ListGroup,
  ListRow,
  StatusBarFade,
  OfflineNote,
  Text,
  layout,
  motion,
  space,
  useTheme,
} from "@/ui";

import { useAccounts } from "../api/accounts";
import { useHeldAlerts } from "../api/alerts";
import { AccountRow } from "../components/AccountRow";
import { BankLogo } from "../components/BankLogo";
import { HeldAlertSheet } from "../components/HeldAlertSheet";
import { heldLine, heldTitle } from "../describe";
import {
  AddAccountSheet,
  type NewAccount,
} from "../components/AddAccountSheet";
import { NetWorthCard, segmentColour } from "../components/NetWorthCard";
import { netWorthOf, sliceOf, splitOf } from "../split";

/**
 * The Accounts tab (Figma 140:40250): net worth and how it's spread
 * across accounts, the open accounts, and the closed ones behind a row. Alerts
 * waiting for an account come first: they need the user.
 */
export function AccountsScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const online = useOnline();
  const currency = usePlanCurrency();
  const accounts = useAccounts();
  const [adding, setAdding] = useState(false);
  // The Plan's "Add account" opens this tab with the sheet up.
  const { add, held: heldKey } = useLocalSearchParams<{
    add?: string;
    held?: string;
  }>();
  const sheetUp = adding || add === "1";
  const closeSheet = () => {
    setAdding(false);
    if (add) router.setParams({ add: undefined });
  };
  const [selected, setSelected] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const held = useHeldAlerts();
  const [heldOpen, setHeldOpen] = useState<HeldAlertGroup | null>(null);
  const [heldUp, setHeldUp] = useState(false);
  // An update about waiting alerts opens this tab with their sheet up. They're
  // read again first, as they may be newer than the list, or already placed.
  const { refetch: readHeld } = held;
  useEffect(() => {
    if (!heldKey) return;
    let left = false;
    void readHeld().then(({ data }) => {
      if (left) return;
      const group =
        heldKey === ANY_HELD
          ? data?.[0]
          : data?.find(({ key }) => key === heldKey);
      if (group) {
        setHeldOpen(group);
        setHeldUp(true);
      }
      router.setParams({ held: undefined });
    });
    return () => {
      left = true;
    };
  }, [heldKey, readHeld, router]);
  const all = useMemo(() => accounts.data ?? [], [accounts.data]);
  const open = all.filter((a) => !a.closed_at);
  // Until any alert setup has begun, one card asks for it instead of every
  // row saying "Alerts not set up".
  const readable = open.filter((a) => a.alerts);
  const neverSetUp =
    readable.length > 0 &&
    readable.every((a) => a.alerts?.state === "not_set_up");
  const closed = all.length - open.length;
  const slices = useMemo(() => splitOf(all), [all]);

  const startAdding = (choice: NewAccount) => {
    closeSheet();
    router.push({ pathname: "/add-account", params: paramsOf(choice) });
  };

  return (
    <View style={styles.screen}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.text.secondary}
            colors={[colors.accent.brand]}
            onRefresh={async () => {
              setRefreshing(true);
              await Promise.all([accounts.refetch(), readHeld()]);
              setRefreshing(false);
            }}
          />
        }
        testID="accounts"
      >
        <View style={styles.header}>
          <Text
            variant="headlineMediumEmphasized"
            accessibilityRole="header"
            style={styles.title}
          >
            Accounts
          </Text>
          {open.length > 0 ? (
            <Button
              label="Add account"
              icon={Plus}
              size="sm"
              onPress={() => setAdding(true)}
              testID="accounts-add"
            />
          ) : null}
        </View>
        {!online && accounts.data ? (
          <OfflineNote>
            Offline. These are your last saved balances.
          </OfflineNote>
        ) : null}

        {held.data && held.data.length > 0 ? (
          <ListGroup title="Alerts waiting for an account">
            {held.data.map((group) => (
              <ListRow
                key={group.key}
                leading={
                  <BankLogo
                    logoUrl={group.logo_url}
                    institution={group.bank_name}
                  />
                }
                title={heldTitle(group)}
                subtitle={heldLine(group)}
                accessory="chevron"
                onPress={() => {
                  setHeldOpen(group);
                  setHeldUp(true);
                }}
                testID={`held-${group.key}`}
              />
            ))}
          </ListGroup>
        ) : null}

        {accounts.data ? (
          open.length > 0 ? (
            <>
              {neverSetUp ? (
                <Card
                  padded
                  style={styles.setup}
                  testID="accounts-setup-alerts"
                >
                  <Text variant="titleMedium">
                    Let MoniMata read your bank alerts
                  </Text>
                  <Text tone="secondary">
                    Forward your bank&apos;s alert emails from Gmail once, and
                    every transaction arrives here on its own.
                  </Text>
                  <Button
                    label="Set up alerts"
                    size="sm"
                    onPress={() => router.push("/bank-alerts")}
                    style={styles.setupButton}
                  />
                </Card>
              ) : null}
              <NetWorthCard
                netWorth={netWorthOf(all)}
                currency={currency}
                slices={slices}
                selected={selected}
                onSelect={setSelected}
                onOpen={() => router.push("/net-worth")}
              />
              <Animated.View
                layout={LinearTransition.duration(motion.duration.base)}
              >
                <ListGroup>
                  {open.map((account) => {
                    const slice = sliceOf(slices, account);
                    return (
                      <AccountRow
                        key={account.id}
                        account={account}
                        currency={currency}
                        dot={
                          slice
                            ? segmentColour(colors, slice.colour)
                            : undefined
                        }
                        highlighted={slice != null && slice.key === selected}
                        quietOnly={neverSetUp}
                        onPress={() =>
                          router.push({
                            pathname: "/account/[id]",
                            params: { id: account.id },
                          })
                        }
                      />
                    );
                  })}
                </ListGroup>
              </Animated.View>
            </>
          ) : (
            <EmptyState
              title="Add your first account"
              body="Your accounts' balances become the money you give jobs in your plan."
              action={{ label: "Add account", onPress: () => setAdding(true) }}
            />
          )
        ) : accounts.isError ? (
          <EmptyState
            title="Your accounts didn't load"
            body={errorMessage(accounts.error)}
            action={{
              label: "Try again",
              onPress: () => void accounts.refetch(),
            }}
          />
        ) : (
          <ActivityIndicator
            accessibilityLabel="Loading your accounts"
            color={colors.text.secondary}
            style={styles.loading}
          />
        )}

        {closed > 0 ? (
          <ListGroup>
            <ListRow
              title="Closed accounts"
              trailing={<Badge label={String(closed)} tone="neutral" />}
              accessory="chevron"
              onPress={() => router.push("/closed-accounts")}
              testID="accounts-closed"
            />
          </ListGroup>
        ) : null}
        <DevLinks />
      </ScrollView>
      <StatusBarFade />

      <HeldAlertSheet
        key={heldOpen?.key}
        group={heldOpen}
        isPresented={heldUp}
        onDismiss={() => setHeldUp(false)}
        onAdd={(group) => {
          setHeldUp(false);
          router.push({ pathname: "/add-account", params: heldParams(group) });
        }}
        onOpenAccount={(id) => {
          setHeldUp(false);
          router.push({ pathname: "/account/[id]", params: { id } });
        }}
      />
      <AddAccountSheet
        isPresented={sheetUp}
        onDismiss={closeSheet}
        onPick={startAdding}
      />
      <AddTransactionButton />
    </View>
  );
}

/** Add account's params for an account whose alerts are waiting. */
export function heldParams(group: HeldAlertGroup): Record<string, string> {
  return {
    kind: "bank",
    slug: group.bank_slug,
    institution: group.bank_name,
    logo: group.logo_url ?? "",
    fromAlerts: "1",
    last4: group.account_last4 ?? "",
    startBalance:
      group.start_balance == null ? "" : String(group.start_balance),
  };
}

/** The account form's route params for a choice on Add account. */
export function paramsOf(choice: NewAccount): Record<string, string> {
  switch (choice.kind) {
    case "bank":
      return {
        kind: "bank",
        slug: choice.bank.slug,
        institution: choice.bank.name,
        logo: choice.bank.logo_url ?? "",
      };
    case "cash":
      return { kind: "cash" };
    case "other":
      return { kind: "other", institution: choice.institution };
  }
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    padding: layout.screenPadding,
    paddingTop: space[12],
    paddingBottom: FAB_CLEARANCE,
    gap: layout.sectionGap,
  },
  // At large text sizes the button drops under the title, not into it.
  header: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space[3],
  },
  title: { flexShrink: 0 },
  setup: { gap: space[2] },
  setupButton: { alignSelf: "flex-start", marginTop: space[1] },
  loading: { marginTop: space[10] },
});
