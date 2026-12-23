import { useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";

import {
  ChipGroup,
  ChoiceMenu,
  FAB_CLEARANCE,
  SearchField,
  StatusBarFade,
  Text,
  space,
  useTheme,
} from "@/ui";

import { usePlanAccounts, type Show } from "../api/transactions";
import { AddTransactionButton } from "../components/AddTransactionButton";
import { TransactionList } from "../components/TransactionList";
import { WaitingList } from "../components/WaitingList";

const SHOWS = [
  { value: "all", label: "All", testID: "show-all" },
  { value: "review", label: "To review", testID: "show-review" },
  { value: "in", label: "In", testID: "show-in" },
  { value: "out", label: "Out", testID: "show-out" },
] as const satisfies readonly { value: Show; label: string; testID: string }[];

const EVERY = "every";

const EMPTY = {
  none: {
    title: "No transactions yet",
    body: "Add one with the + button, or forward your bank alerts.",
  },
  reviewed: {
    title: "Nothing to review",
    body: "Everything you've spent has a category.",
  },
  narrowed: {
    title: "Nothing matches",
    body: "Try other words, or show all.",
  },
};

/**
 * The Transactions tab: every one in the Plan, searched and filtered. It keeps
 * its search while the user is on another tab, but a link to it brings a new
 * `at`, which starts it afresh: an old search could hide what the link is for.
 */
export function TransactionsScreen() {
  const { at } = useLocalSearchParams<{ at?: string }>();
  return <Transactions key={at} />;
}

function Transactions() {
  const { colors } = useTheme();
  const accounts = usePlanAccounts();
  const [show, setShow] = useState<Show>("all");
  const [chosen, setChosen] = useState(EVERY);
  const [search, setSearch] = useState("");
  const names = useMemo(
    () => new Map((accounts.data ?? []).map((a) => [a.id, a.name])),
    [accounts.data],
  );
  // An account deleted since it was chosen is no longer one to filter by.
  const accountId = names.has(chosen) ? chosen : EVERY;
  const searching = search.trim() !== "";

  return (
    <View
      style={[styles.screen, { backgroundColor: colors.background.screen }]}
    >
      <TransactionList
        filters={{
          show,
          accountId: accountId === EVERY ? null : accountId,
          search,
        }}
        accountNames={accountId === EVERY ? names : undefined}
        empty={
          show === "review" && !searching
            ? EMPTY.reviewed
            : show !== "all" || accountId !== EVERY || searching
              ? EMPTY.narrowed
              : EMPTY.none
        }
        top={space[12]}
        clearance={FAB_CLEARANCE}
        header={
          <>
            <View style={styles.header}>
              <Text
                variant="headlineMediumEmphasized"
                accessibilityRole="header"
              >
                Transactions
              </Text>
              <SearchField
                value={search}
                onChangeText={setSearch}
                placeholder="Search transactions"
                autoCorrect={false}
                testID="transactions-search"
              />
              <ChipGroup
                options={SHOWS}
                value={show}
                onChange={setShow}
                accessibilityLabel="Show"
              />
              {names.size > 1 ? (
                <View style={styles.account}>
                  <ChoiceMenu
                    value={accountId}
                    options={[
                      { value: EVERY, label: "All accounts" },
                      ...[...names].map(([value, label]) => ({ value, label })),
                    ]}
                    onChange={setChosen}
                    accessibilityLabel="Account"
                    testID="transactions-account"
                  />
                </View>
              ) : null}
            </View>
            {/* What's waiting can't be searched, and isn't to review yet. */}
            {show === "all" && !searching ? (
              <WaitingList
                accountId={accountId === EVERY ? undefined : accountId}
              />
            ) : null}
          </>
        }
      />
      <StatusBarFade />
      <AddTransactionButton />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { gap: space[3] },
  account: { flexDirection: "row" },
});
