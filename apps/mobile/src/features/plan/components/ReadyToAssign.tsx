import { ChevronDown } from "@untitledui/icons/ChevronDown";
import { Eye } from "@untitledui/icons/Eye";
import { EyeOff } from "@untitledui/icons/EyeOff";
import { Pressable, StyleSheet, View } from "react-native";

import { MILLIUNITS } from "@/lib/money/format";
import {
  toggleAmountsHidden,
  useAmountsHidden,
} from "@/lib/preferences/amounts";
import { Amount, Icon, Text, sizes, space } from "@/ui";

import { longMonthLabel, shortMonthLabel, type Month } from "../month";

type Props = {
  /** Milliunits; null while the month first loads. */
  amount: number | null;
  currency: string;
  month: Month;
  onPickMonth: () => void;
  /** The figure opens Recent moves (Q104). */
  onOpenMoves: () => void;
};

/**
 * The Plan's headline (Q78): Ready to Assign for the month on show. The
 * month opens the month picker; the eye hides every amount in the app (Q83).
 */
export function ReadyToAssign({
  amount,
  currency,
  month,
  onPickMonth,
  onOpenMoves,
}: Props) {
  const hidden = useAmountsHidden((state) => state.hidden);
  return (
    <View style={styles.hero}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Ready to Assign, ${longMonthLabel(month)}`}
        accessibilityHint="Opens the month picker"
        onPress={onPickMonth}
        hitSlop={space[2]}
        style={({ pressed }) => [styles.label, pressed && styles.pressed]}
        testID="pick-month"
      >
        <Text variant="bodyMedium" tone="secondary">
          Ready to Assign · {shortMonthLabel(month)}
        </Text>
        <Icon icon={ChevronDown} size="xs" tone="secondary" />
      </Pressable>
      <View style={styles.figure}>
        {amount === null ? (
          <Text variant="headlineLargeEmphasized" tone="secondary">
            –
          </Text>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityHint="Opens Recent moves"
            onPress={onOpenMoves}
            style={({ pressed }) => pressed && styles.pressed}
          >
            <Amount
              amount={amount}
              currency={currency}
              variant="headlineLargeEmphasized"
              tone={amount < 0 ? "danger" : "primary"}
              // Whole amounts drop ".00", as in the design; any fraction shows.
              decimals={amount % MILLIUNITS !== 0}
              testID="ready-to-assign"
            />
          </Pressable>
        )}
        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: hidden }}
          accessibilityLabel="Hide amounts"
          onPress={toggleAmountsHidden}
          hitSlop={(sizes.touchTarget - sizes.icon.md) / 2}
          style={({ pressed }) => pressed && styles.pressed}
          testID="hide-amounts"
        >
          <Icon icon={hidden ? EyeOff : Eye} size="md" tone="secondary" />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: "center", gap: space[2] },
  label: { flexDirection: "row", alignItems: "center", gap: space[1] },
  figure: { flexDirection: "row", alignItems: "center", gap: space[1.5] },
  pressed: { opacity: 0.6 },
});
