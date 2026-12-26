// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";

import { FREQUENCIES } from "@/features/transactions/repeats";
import { useMoneyText } from "@/lib/money/useMoneyText";
import { usePlanCurrency } from "@/lib/plan/currentPlan";
import {
  Amount,
  EmptyState,
  LIST_GAP,
  ListItem,
  positionOf,
  space,
} from "@/ui";
import { Repeat01 } from "@untitledui/icons/Repeat01";

import { useRepeats } from "../api/reports";
import { FigureRow } from "../components/FigureRow";
import { ReportLayout } from "../components/ReportLayout";
import { Understanding } from "../components/Understanding";
import { dayAndMonth } from "../periods";

/** What repeats, soonest first, and what it comes to in a month. */
export function RepeatsScreen() {
  const router = useRouter();
  const currency = usePlanCurrency();
  const { spoken } = useMoneyText(currency);
  const query = useRepeats();
  const report = query.data;

  return (
    <ReportLayout title="Repeats" query={query} testID="repeats">
      {report && report.repeats.length === 0 ? (
        <EmptyState
          title="Nothing repeats yet"
          body="For rent, a subscription or your salary, choose Repeats when you add the transaction, or on one you already have."
          framed={false}
          style={styles.state}
        />
      ) : report ? (
        <>
          <View style={styles.figures}>
            <FigureRow label="Goes out each month" testID="repeats-out">
              <Amount amount={report.out_a_month} currency={currency} />
            </FigureRow>
            <FigureRow label="Comes in each month" testID="repeats-in">
              <Amount amount={report.in_a_month} currency={currency} />
            </FigureRow>
          </View>
          <View style={styles.rows}>
            {report.repeats.map((repeat, i) => {
              const every = FREQUENCIES.find(
                (f) => f.value === repeat.frequency,
              )?.label;
              const next = dayAndMonth(repeat.next_due);
              const amount =
                repeat.type === "debit" ? -repeat.amount : repeat.amount;
              return (
                <ListItem
                  key={repeat.transaction_id}
                  icon={repeat.emoji ?? Repeat01}
                  position={positionOf(i, report.repeats.length)}
                  title={repeat.name}
                  supporting={`${every} · ${next}`}
                  accessibilityLabel={`${repeat.name}, ${spoken(amount)}, ${every}, next on ${next}`}
                  trailing={
                    <Amount
                      amount={amount}
                      currency={currency}
                      sign={repeat.type === "credit" ? "always" : "negative"}
                    />
                  }
                  onPress={() =>
                    router.push({
                      pathname: "/transaction/[id]",
                      params: { id: repeat.transaction_id },
                    })
                  }
                  testID={`repeat-${repeat.transaction_id}`}
                />
              );
            })}
          </View>
          <Understanding
            title="Understanding repeats"
            paragraphs={[
              "MoniMata adds each of these on its day, so your plan is ready for it. When your bank reports the payment, that takes its place.",
              "The monthly figures spread out what doesn't come monthly: a yearly payment counts as a twelfth. Transfers between your accounts are in neither.",
              "Tap one to change or stop it.",
            ]}
          />
        </>
      ) : null}
    </ReportLayout>
  );
}

const styles = StyleSheet.create({
  figures: { gap: space[2] },
  rows: { gap: LIST_GAP },
  state: { marginTop: space[10] },
});
