/**
 * "View all plans" from the paywall (Q71): yearly and monthly, with their
 * store prices and trial. Picking one changes what the paywall sells. Figma
 * has no frame for it; it follows the questionnaire's option cards.
 */
import { useQuery } from "@tanstack/react-query";
import { Check } from "@untitledui/icons/Check";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { useSession } from "@/lib/auth/session";
import type { Billing, PlanOption } from "@/lib/purchases/purchases";
import {
  Button,
  Icon,
  radius,
  SheetScaffold,
  space,
  Text,
  useTheme,
} from "@/ui";

import { planOptionsQuery, yearlySaving } from "../api/offerings";
import { setBilling, useOnboarding } from "../store";

export function PlansSheet() {
  const userId = useSession((state) => state.userId);
  const { data: options = [] } = useQuery(planOptionsQuery(userId));
  const current = useOnboarding((state) => state.billing);
  const [picked, setPicked] = useState<Billing>(current);
  const saving = yearlySaving(options);

  return (
    <SheetScaffold
      title="All plans"
      subtitle="Both have every feature. Cancel any time in your store settings."
      scroll={false}
      style={styles.sheet}
      footer={
        <Button
          label="Continue"
          disabled={options.length === 0}
          onPress={() => {
            setBilling(picked);
            router.back();
          }}
        />
      }
    >
      <View accessibilityRole="radiogroup" style={styles.options}>
        {options.map((option) => (
          <PlanCard
            key={option.billing}
            option={option}
            badge={
              option.billing === "yearly" && saving
                ? `Save ${saving}%`
                : undefined
            }
            selected={picked === option.billing}
            onPress={() => setPicked(option.billing)}
          />
        ))}
      </View>
    </SheetScaffold>
  );
}

function PlanCard({
  option,
  badge,
  selected,
  onPress,
}: {
  option: PlanOption;
  badge?: string;
  selected: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const yearly = option.billing === "yearly";
  const name = yearly ? "Yearly" : "Monthly";
  const price = `${option.price} / ${yearly ? "year" : "month"}`;
  const detail = [
    yearly && option.perMonth ? `${option.perMonth} / month` : null,
    option.trialDays ? `${option.trialDays} days free` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={[name, price, detail, badge]
        .filter(Boolean)
        .join(", ")}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: selected
            ? colors.background.brandTint
            : colors.background.card,
          borderColor: selected
            ? colors.border.selected
            : colors.border.default,
          opacity: pressed ? 0.8 : 1,
        },
      ]}
    >
      <View style={styles.text}>
        <View style={styles.nameRow}>
          <Text variant="headline">{name}</Text>
          {badge ? (
            <View
              style={[styles.badge, { backgroundColor: colors.accent.lime }]}
            >
              <Text
                variant="captionStrong"
                style={{ color: colors.text.onAccent }}
              >
                {badge}
              </Text>
            </View>
          ) : null}
        </View>
        <Text variant="bodyStrong">{price}</Text>
        {detail ? (
          <Text variant="caption" tone="secondary">
            {detail}
          </Text>
        ) : null}
      </View>
      <View
        style={[
          styles.radio,
          {
            borderColor: selected ? colors.accent.lime : colors.border.strong,
            backgroundColor: selected ? colors.accent.lime : "transparent",
          },
        ]}
      >
        {selected ? (
          <Icon icon={Check} size="xs" color={colors.text.onAccent} />
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 0 },
  options: { gap: space[3], marginTop: space[4] },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    padding: space[4],
    borderRadius: radius.lg,
    borderWidth: 1,
  },
  text: { flex: 1, gap: space[1] },
  nameRow: { flexDirection: "row", alignItems: "center", gap: space[2] },
  badge: {
    paddingHorizontal: space[2],
    paddingVertical: space[0.5],
    borderRadius: radius.full,
  },
  radio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
});
