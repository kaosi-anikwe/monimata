import type { BudgetCategory } from "@monimata/shared-types";
import { StyleSheet, View, useWindowDimensions } from "react-native";

import { MILLIUNITS, spokenMoney } from "@/lib/money/format";
import { useAmountsHidden } from "@/lib/preferences/amounts";
import {
  Amount,
  Emoji,
  FundingBar,
  ProgressRing,
  Text,
  radius,
  sizes,
  space,
  useTheme,
} from "@/ui";

import { categoryLook, type CategoryState } from "../status";
import type { CategoryView } from "../store";

type Props = {
  category: BudgetCategory;
  currency: string;
  /** A ring round the emoji, or a bar under the row (Q85). */
  view: CategoryView;
};

/**
 * One category in the Plan (Figma "Home screen" 42:6292, the Bills rows):
 * its emoji in a progress ring, its name, what its month looks like, and
 * its Available.
 */
export function CategoryRow({ category, currency, view }: Props) {
  const { colors } = useTheme();
  const look = categoryLook(category);
  // At large text sizes the pill moves under the status line, so neither
  // squeezes the other.
  const stacked = useWindowDimensions().fontScale >= STACK_AT_FONT_SCALE;
  const hidden = useAmountsHidden((state) => state.hidden);
  const spoken = (amount: number) =>
    hidden ? "amount hidden" : spokenMoney(amount, currency);

  const pill = (
    <AvailablePill amount={category.available} currency={currency} />
  );

  const emoji = <Emoji emoji={category.emoji ?? "•"} box={sizes.ring.size} />;
  const { progress } = look;

  return (
    <View
      accessible
      accessibilityLabel={`${category.name}, ${spokenState(look.state, spoken)}, Available ${spoken(category.available)}`}
      style={view === "bars" && styles.withBar}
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
    </View>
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
  }
}

/**
 * The Available pill. The ring and the status line already say how the
 * month is going, so the pill only adds colour when the amount is negative.
 */
function AvailablePill({
  amount,
  currency,
}: {
  amount: number;
  currency: string;
}) {
  const { colors } = useTheme();
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      style={[styles.pill, { borderColor: colors.border.default }]}
    >
      <Amount
        amount={amount}
        currency={currency}
        variant="labelLarge"
        tone={amount < 0 ? "danger" : "primary"}
      />
    </View>
  );
}

/** Status lines drop ".00" from whole amounts; any fraction shows. */
function hasFraction(amount: number): boolean {
  return amount % MILLIUNITS !== 0;
}

const STACK_AT_FONT_SCALE = 1.5;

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
