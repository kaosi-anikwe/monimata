// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type {
  AutoAssignOption,
  AutoAssignStrategy,
} from "@monimata/shared-types";
import { ArrowLeft } from "@untitledui/icons/ArrowLeft";
import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";

import { errorMessage } from "@/lib/api/errors";
import { useMoneyText } from "@/lib/money/useMoneyText";
import {
  Amount,
  EmptyState,
  IconButton,
  ListGroup,
  ListRow,
  SheetEnd,
  sheetScroll,
  space,
  Text,
  useTheme,
} from "@/ui";

import { useAutoAssign, useAutoAssignOptions } from "../api/changes";
import { addMonths, monthName, parseMonth, type Month } from "../month";
import { READY_TO_ASSIGN } from "../moves";

const WAYS: Record<
  AutoAssignStrategy,
  { title: string; what: (lastMonth: string) => string }
> = {
  underfunded: {
    title: "Underfunded",
    what: () => "Overspending, targets and repeats, most urgent first",
  },
  assigned_last_month: {
    title: "Assigned last month",
    what: (lastMonth) => `Up to what you assigned in ${lastMonth}`,
  },
  spent_last_month: {
    title: "Spent last month",
    what: (lastMonth) => `Up to what you spent in ${lastMonth}`,
  },
  avg_assigned: {
    title: "Average assigned",
    what: () => "Up to what you assign in a usual month",
  },
  avg_spent: {
    title: "Average spent",
    what: () => "Up to what you spend in a usual month",
  },
  reduce_overfunding: {
    title: "Reduce overfunding",
    what: () => `Back to ${READY_TO_ASSIGN}: what targets don't need`,
  },
};

type Props = {
  month: Month;
  currency: string;
  /** Whether any category still needs money. */
  anyNeeded: boolean;
  onBack: () => void;
  onDone: () => void;
};

/**
 * The six ways to auto-assign, each with what it would do now, worked out by
 * the API. Tapping one does it, as a change that can be undone.
 */
export function AutoAssignOptions({
  month,
  currency,
  anyNeeded,
  onBack,
  onDone,
}: Props) {
  const { colors } = useTheme();
  const options = useAutoAssignOptions(month);
  const assign = useAutoAssign(month);
  const lastMonth = monthName(parseMonth(addMonths(month, -1)).index);

  return (
    <View style={styles.page}>
      <View style={styles.head}>
        <IconButton
          icon={ArrowLeft}
          accessibilityLabel="Back to categories"
          onPress={onBack}
          testID="auto-assign-back"
        />
        <Text variant="bodyMedium" tone="secondary" style={styles.flex}>
          Each one goes through all your categories. You can undo it.
        </Text>
      </View>
      {assign.isError ? (
        <Text variant="bodyMedium" tone="danger" accessibilityRole="alert">
          {errorMessage(assign.error)}
        </Text>
      ) : null}
      {options.data ? (
        <ScrollView
          style={[styles.flex, sheetScroll.view]}
          contentContainerStyle={sheetScroll.content}
        >
          <ListGroup>
            {options.data.map((option) => (
              <Way
                key={option.strategy}
                option={option}
                lastMonth={lastMonth}
                currency={currency}
                anyNeeded={anyNeeded}
                busy={assign.isPending && assign.variables === option.strategy}
                onChoose={
                  assign.isPending
                    ? undefined
                    : () =>
                        assign.mutate(option.strategy, { onSuccess: onDone })
                }
              />
            ))}
          </ListGroup>
          <SheetEnd />
        </ScrollView>
      ) : options.isError ? (
        <EmptyState
          title="The amounts didn't load"
          body={errorMessage(options.error)}
          action={{ label: "Try again", onPress: () => void options.refetch() }}
        />
      ) : (
        <ActivityIndicator
          accessibilityLabel="Working out the amounts"
          color={colors.text.secondary}
          style={styles.loading}
        />
      )}
    </View>
  );
}

type WayProps = {
  option: AutoAssignOption;
  lastMonth: string;
  currency: string;
  anyNeeded: boolean;
  busy: boolean;
  /** None while one is being done. */
  onChoose?: () => void;
};

function Way({
  option,
  lastMonth,
  currency,
  anyNeeded,
  busy,
  onChoose,
}: WayProps) {
  const money = useMoneyText(currency);
  const { title, what } = WAYS[option.strategy];
  const amount = Math.abs(option.total_assigned);
  const idle = option.assignments_made === 0;
  const below = !idle && option.ready_to_assign < 0;
  // Underfunded only gives what there is.
  const nothing =
    option.strategy === "underfunded" && anyNeeded
      ? "No money left"
      : "Nothing to do";
  const about = busy ? "Assigning…" : what(lastMonth);
  const warning = (shown: string) =>
    money.hidden
      ? `Takes ${READY_TO_ASSIGN} below zero`
      : `Takes ${READY_TO_ASSIGN} to ${shown}`;

  return (
    <ListRow
      title={title}
      subtitle={
        <>
          <Text variant="bodyMedium" tone="secondary">
            {about}
          </Text>
          {below ? (
            <Text variant="bodyMedium" tone="danger">
              {warning(money.shown(option.ready_to_assign))}
            </Text>
          ) : null}
        </>
      }
      trailing={
        idle ? (
          <Text variant="bodyMedium" tone="secondary">
            {nothing}
          </Text>
        ) : (
          <Amount amount={amount} currency={currency} variant="labelLarge" />
        )
      }
      accessibilityLabel={[
        title,
        idle ? nothing.toLowerCase() : money.spoken(amount),
        about,
        below ? warning(money.spoken(option.ready_to_assign)) : null,
      ]
        .filter(Boolean)
        .join(", ")}
      onPress={idle ? undefined : onChoose}
      testID={`auto-assign-${option.strategy}`}
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  page: { flex: 1, gap: space[3] },
  head: { flexDirection: "row", alignItems: "center", gap: space[3] },
  loading: { marginTop: space[8] },
});
