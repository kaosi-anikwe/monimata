// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Nudge } from "@monimata/shared-types";
import { useRouter, type Href } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { openPlan } from "@/features/plan/switching";
import { dayLabel, timeLabel } from "@/lib/time/day";
import { Amount, Button, ListGroup, ListRow, Sheet, Text, space } from "@/ui";

import { useOpenNudge } from "../api/nudges";

type Props = {
  nudge: Nudge | null;
  isPresented: boolean;
  onDismiss: () => void;
  /** The screen it's opened from, which it then has no button to. */
  here?: "category" | "transaction";
};

/** Opening a Nudge in its sheet, which marks it read. Spread `props`. */
export function useNudgeSheet() {
  const read = useOpenNudge();
  // Kept while the sheet closes, so it doesn't empty on its way down.
  const [nudge, setNudge] = useState<Nudge | null>(null);
  const [isPresented, setPresented] = useState(false);
  return {
    open: (next: Nudge) => {
      read.mutate(next);
      setNudge(next);
      setPresented(true);
    },
    props: { nudge, isPresented, onDismiss: () => setPresented(false) },
  };
}

/**
 * One Nudge (Figma "Nudge detail"): what it says, the figures it was sent
 * for, what to do about it, and a way there.
 */
export function NudgeSheet({ nudge, isPresented, onDismiss, here }: Props) {
  const router = useRouter();
  const context =
    nudge?.context && "evt_type" in nudge.context ? nudge.context : null;
  const sent = nudge ? new Date(nudge.created_at) : null;
  const currency = context?.currency ?? "NGN";
  const left = context?.budget_remaining;
  const advice = context ? adviceFor(context) : null;
  const to =
    nudge?.context?.screen === "review"
      ? ({ label: "Review now", href: "/review" } as const)
      : nudge && context
        ? placeFor(nudge, context, here)
        : null;

  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      title={nudge?.title ?? "Nudge"}
      subtitle={sent ? `${dayLabel(sent)}, ${timeLabel(sent)}` : undefined}
      footer={
        to ? (
          <Button
            label={to.label}
            onPress={() => {
              onDismiss();
              openPlan(nudge?.plan_id);
              router.push(to.href);
            }}
            testID="nudge-go"
          />
        ) : undefined
      }
      testID="nudge-sheet"
    >
      {nudge ? (
        <View style={styles.body}>
          <Text>{nudge.message}</Text>
          {context ? (
            <ListGroup title="Why you got this">
              <ListRow
                title={context.amount < 0 ? "You spent" : "You received"}
                trailing={
                  <Amount
                    amount={Math.abs(context.amount)}
                    currency={currency}
                  />
                }
              />
              {context.spend_pct != null ? (
                <ListRow
                  title={`${context.category_name ?? "Budget"} used`}
                  trailing={<Text>{Math.round(context.spend_pct * 100)}%</Text>}
                />
              ) : null}
              {left != null ? (
                <ListRow
                  title={left < 0 ? "Overspent by" : "Left at the time"}
                  trailing={
                    <Amount
                      amount={Math.abs(left)}
                      currency={currency}
                      tone={left < 0 ? "danger" : "primary"}
                    />
                  }
                />
              ) : null}
            </ListGroup>
          ) : null}
          {advice ? <Text tone="secondary">{advice}</Text> : null}
        </View>
      ) : null}
    </Sheet>
  );
}

type RuleContext = Extract<NonNullable<Nudge["context"]>, { evt_type: string }>;

/** What the user can do about it, or null when it's only good news. */
export function adviceFor(context: RuleContext): string | null {
  const category = context.category_name;
  if (context.amount > 0) {
    return category ? null : "Give it a job: assign it in your plan.";
  }
  if (!context.category_id) {
    return "Give it a category so your plan stays right.";
  }
  if ((context.budget_remaining ?? 0) < 0) {
    return `Cover ${category ?? "it"} by moving money from another category.`;
  }
  if ((context.spend_pct ?? 0) >= 0.8) {
    return `Slow down on ${category ?? "it"}, or move money in from another category.`;
  }
  return null;
}

/** The button to the category or transaction it's about. */
function placeFor(
  nudge: Nudge,
  context: RuleContext,
  here: Props["here"],
): { label: string; href: Href } | null {
  const category = nudge.category_id
    ? {
        label: `See ${context.category_name ?? "the category"}`,
        href: {
          pathname: "/category/[id]",
          params: { id: nudge.category_id },
        } as const,
      }
    : null;
  const transaction = context.transaction_id
    ? {
        label: "See the transaction",
        href: {
          pathname: "/transaction/[id]",
          params: { id: context.transaction_id },
        } as const,
      }
    : null;
  if (here === "transaction") return category;
  if (here === "category") return transaction;
  const onTransaction =
    context.screen === "transaction" || context.screen === "transactions";
  return onTransaction ? (transaction ?? category) : (category ?? transaction);
}

const styles = StyleSheet.create({ body: { gap: space[4] } });
