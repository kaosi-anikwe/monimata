import { StyleSheet, View } from "react-native";

import { Amount, radius, space, useTheme } from "@/ui";

/** An overspent amount in its red tint pill (Figma 109:24545, red as on the Plan). */
export function OverspentPill({
  amount,
  currency,
}: {
  amount: number;
  currency: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.pill, { backgroundColor: colors.status.dangerTint }]}>
      <Amount
        amount={amount}
        currency={currency}
        variant="labelLarge"
        tone="danger"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    paddingHorizontal: space[3],
    paddingVertical: space[1],
    borderRadius: radius.full,
  },
});
