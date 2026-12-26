// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { BudgetCategory } from "@monimata/shared-types";
import { Pressable, StyleSheet, View, type ViewStyle } from "react-native";
import Animated, {
  type CSSTransitionProperties,
} from "react-native-reanimated";

import { MILLIUNITS, spokenMoney } from "@/lib/money/format";
import { useAmountsHidden } from "@/lib/preferences/amounts";
import {
  Amount,
  Emoji,
  FundingBar,
  ProgressRing,
  Text,
  motion,
  radius,
  sizes,
  space,
  useRolling,
  useTheme,
  type TextTone,
  useStacked,
} from "@/ui";

import {
  categoryLook,
  pillTone,
  type CategoryState,
  type PillTone,
} from "../status";
import type { CategoryView } from "../store";

type Props = {
  category: BudgetCategory;
  currency: string;
  /** The month shown: a new month's figures appear at once, not rolling. */
  month: string;
  /** A ring round the emoji, or a bar under the row. */
  view: CategoryView;
  /** Opens the category's detail. */
  onPress?: () => void;
};

/**
 * One category in the Plan (Figma "Home screen" 42:6292, the Bills rows):
 * its emoji in a progress ring, its name, what its month looks like, and
 * its Available.
 */
export function CategoryRow({
  category,
  currency,
  month,
  view,
  onPress,
}: Props) {
  const { colors } = useTheme();
  const look = categoryLook(category);
  // At large text sizes the pill moves under the status line, so neither
  // squeezes the other.
  const stacked = useStacked();
  const hidden = useAmountsHidden((state) => state.hidden);
  const spoken = (amount: number) =>
    hidden ? "amount hidden" : spokenMoney(amount, currency);

  const pill = (
    <AvailablePill category={category} currency={currency} month={month} />
  );

  const emoji = <Emoji emoji={category.emoji ?? "•"} box={sizes.ring.size} />;
  const { progress } = look;

  return (
    <Pressable
      accessible
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityHint={onPress ? "Shows its details" : undefined}
      accessibilityLabel={`${category.name}, ${spokenState(look.state, spoken)}, Available ${spoken(category.available)}`}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [
        view === "bars" && styles.withBar,
        pressed && styles.pressed,
      ]}
      testID={`category-${category.id}`}
    >
      <View style={[styles.row, stacked && styles.stackedRow]}>
        {view === "rings" ? (
          <ProgressRing
            value={look.ring}
            tone={look.tone}
            accessibilityLabel=""
          >
            {emoji}
          </ProgressRing>
        ) : (
          <View
            style={[
              styles.emojiDisc,
              { backgroundColor: colors.background.subtle },
            ]}
          >
            {emoji}
          </View>
        )}
        <View style={styles.text}>
          <Text
            variant="bodyMedium"
            tone="secondary"
            numberOfLines={stacked ? 2 : 1}
          >
            {category.name}
          </Text>
          <StatusLine state={look.state} currency={currency} />
          {stacked && pill}
        </View>
        {!stacked && pill}
      </View>
      {view === "bars" && (
        <FundingBar
          spent={progress.spent}
          available={progress.available}
          overspent={progress.overspent}
          needed={progress.needed}
          tone={look.tone}
          size="thin"
          accessibilityLabel=""
          testID={`category-bar-${category.id}`}
        />
      )}
    </Pressable>
  );
}

function StatusLine({
  state,
  currency,
}: {
  state: CategoryState;
  currency: string;
}) {
  switch (state.kind) {
    case "overspent":
      return (
        <Text variant="bodyLarge" tone="danger" numberOfLines={2}>
          <Amount
            amount={state.amount}
            currency={currency}
            variant="bodyLarge"
            tone="danger"
            decimals={hasFraction(state.amount)}
          />{" "}
          overspent
        </Text>
      );
    case "underfunded":
      return (
        <Text variant="bodyLarge" numberOfLines={2}>
          <Amount
            amount={state.amount}
            currency={currency}
            variant="bodyLarge"
            decimals={hasFraction(state.amount)}
          />{" "}
          more needed
        </Text>
      );
    case "spent":
      return (
        <Text variant="bodyLarge" numberOfLines={2}>
          <Amount
            amount={state.amount}
            currency={currency}
            variant="bodyLarge"
            decimals={hasFraction(state.amount)}
          />{" "}
          spent
        </Text>
      );
    case "funded":
      return <Text variant="bodyLarge">Funded</Text>;
    case "ready":
      return <Text variant="bodyLarge">Nothing spent yet</Text>;
    case "unassigned":
      return <Text variant="bodyLarge">Not assigned yet</Text>;
    case "snoozed":
      return <Text variant="bodyLarge">Snoozed</Text>;
  }
}

function spokenState(
  state: CategoryState,
  spoken: (amount: number) => string,
): string {
  switch (state.kind) {
    case "overspent":
      return `${spoken(state.amount)} overspent`;
    case "underfunded":
      return `${spoken(state.amount)} more needed`;
    case "spent":
      return `${spoken(state.amount)} spent`;
    case "funded":
      return "Funded";
    case "ready":
      return "Nothing spent yet";
    case "unassigned":
      return "Not assigned yet";
    case "snoozed":
      return "Snoozed";
  }
}

/**
 * The Available pill, coloured by how the category stands. After
 * money moves its figure rolls to the new one, and its colour changes as
 * the figure crosses zero or the target's need: red, amber, green.
 */
function AvailablePill({
  category,
  currency,
  month,
}: {
  category: BudgetCategory;
  currency: string;
  month: string;
}) {
  const { colors } = useTheme();
  const rolled = useRolling(category.available, `${month}:${category.id}`);
  // Whole units while rolling, so the cents don't flicker; exact at rest.
  const shown = rolled.rolling
    ? Math.round(rolled.value / MILLIUNITS) * MILLIUNITS
    : category.available;
  const tone = pillTone(rolled.rolling ? rolled.value : shown, category);
  const look = PILL[tone];
  const fill = look.fill ? colors.status[look.fill] : "transparent";
  return (
    <Animated.View
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.pill,
        pillColour,
        {
          backgroundColor: fill,
          borderColor: look.fill ? fill : colors.border.default,
        },
      ]}
      testID={`category-pill-${category.id}`}
    >
      <Amount
        amount={shown}
        currency={currency}
        variant="labelLarge"
        tone={look.text}
      />
    </Animated.View>
  );
}

const PILL: Record<
  PillTone,
  {
    fill: "dangerTint" | "warningTint" | "positiveTint" | null;
    text: TextTone;
  }
> = {
  danger: { fill: "dangerTint", text: "danger" },
  warning: { fill: "warningTint", text: "warning" },
  positive: { fill: "positiveTint", text: "positive" },
  neutral: { fill: null, text: "primary" },
};

/** Status lines drop ".00" from whole amounts; any fraction shows. */
function hasFraction(amount: number): boolean {
  return amount % MILLIUNITS !== 0;
}

const styles = StyleSheet.create({
  withBar: { gap: space[2], paddingBottom: space[3] },
  emojiDisc: {
    width: sizes.ring.size,
    height: sizes.ring.size,
    borderRadius: radius.full,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    minHeight: sizes.row,
  },
  pressed: { opacity: 0.6 },
  stackedRow: { alignItems: "flex-start", paddingVertical: space[2] },
  text: { flex: 1, gap: space[0.5], alignItems: "flex-start" },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[1.5],
    minHeight: sizes.chip,
    paddingVertical: space[1],
    paddingHorizontal: space[2.5],
    borderWidth: 1,
    borderRadius: radius.full,
  },
});

/** The pill's colour shifts with its state. */
const pillColour: CSSTransitionProperties<ViewStyle> = {
  transitionProperty: ["backgroundColor", "borderColor"],
  transitionDuration: motion.duration.fast,
};
