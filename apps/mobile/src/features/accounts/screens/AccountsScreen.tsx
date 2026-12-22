import { Plus } from "@untitledui/icons/Plus";
import { WifiOff } from "@untitledui/icons/WifiOff";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import Animated, { LinearTransition } from "react-native-reanimated";

import { DevLinks } from "@/features/dev-gallery/DevLinks";
import { errorMessage } from "@/lib/api/errors";
import { usePlanCurrency } from "@/lib/plan/currentPlan";
import { useOnline } from "@/lib/query/online";
import {
  Badge,
  Button,
  EmptyState,
  Icon,
  ListGroup,
  ListRow,
  Text,
  layout,
  motion,
  space,
  useTheme,
} from "@/ui";

import { useAccounts } from "../api/accounts";
import { AccountRow } from "../components/AccountRow";
import {
  AddAccountSheet,
  type NewAccount,
} from "../components/AddAccountSheet";
import { NetWorthCard, segmentColour } from "../components/NetWorthCard";
import { netWorthOf, sliceOf, splitOf } from "../split";

/**
 * The Accounts tab (Figma 140:40250, Q183): net worth and how it's spread
 * across accounts, the open accounts, and the closed ones behind a row.
 */
export function AccountsScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const online = useOnline();
  const currency = usePlanCurrency();
  const accounts = useAccounts();
  const [adding, setAdding] = useState(false);
  // The Plan's "Add account" opens this tab with the sheet up.
  const { add } = useLocalSearchParams<{ add?: string }>();
  const sheetUp = adding || add === "1";
  const closeSheet = () => {
    setAdding(false);
    if (add) router.setParams({ add: undefined });
  };
  const [selected, setSelected] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const all = useMemo(() => accounts.data ?? [], [accounts.data]);
  const open = all.filter((a) => !a.closed_at);
  const closed = all.length - open.length;
  const slices = useMemo(() => splitOf(all), [all]);

  const startAdding = (choice: NewAccount) => {
    closeSheet();
    router.push({ pathname: "/add-account", params: paramsOf(choice) });
  };

  return (
    <>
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
              await accounts.refetch();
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
          <View style={styles.offline} accessible>
            <Icon icon={WifiOff} size="xs" tone="secondary" />
            <Text variant="bodyMedium" tone="secondary">
              Offline. These are your last saved balances.
            </Text>
          </View>
        ) : null}

        {accounts.data ? (
          open.length > 0 ? (
            <>
              <NetWorthCard
                netWorth={netWorthOf(all)}
                currency={currency}
                slices={slices}
                selected={selected}
                onSelect={setSelected}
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

      <AddAccountSheet
        isPresented={sheetUp}
        onDismiss={closeSheet}
        onPick={startAdding}
      />
    </>
  );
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
  content: {
    padding: layout.screenPadding,
    paddingTop: space[12],
    paddingBottom: space[12],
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
  offline: { flexDirection: "row", alignItems: "center", gap: space[2] },
  loading: { marginTop: space[10] },
});
