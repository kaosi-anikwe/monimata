import { AlertCircle } from "@untitledui/icons/AlertCircle";
import { ChevronRight } from "@untitledui/icons/ChevronRight";
import { BellOff01 } from "@untitledui/icons/BellOff01";
import { Target04 } from "@untitledui/icons/Target04";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";

import { spokenMoney } from "@/lib/money/format";
import { useAmountsHidden } from "@/lib/preferences/amounts";
import {
  Amount,
  Divider,
  Icon,
  Text,
  motion,
  radius,
  sizes,
  space,
  useTheme,
} from "@/ui";

import type { Alert } from "../attention";

/**
 * The most urgent problem this month, above the Plan's categories:
 * assigning more than there is, overspending (Figma 109:24545), bank alerts
 * that stopped arriving, or targets short of money. One at a time; when there are more, a second row opens
 * Spotlight's Needs attention, which lists them all.
 */
export function AttentionBanner({
  alert,
  more,
  currency,
  onPress,
  onMore,
}: {
  alert: Alert;
  /** Needs attention's other rows. */
  more: number;
  currency: string;
  onPress: () => void;
  onMore: () => void;
}) {
  const { colors } = useTheme();
  const hidden = useAmountsHidden((state) => state.hidden);
  const spoken = (amount: number) =>
    hidden ? "amount hidden" : spokenMoney(amount, currency);
  const danger = alert.kind === "overAssigned" || alert.kind === "overspent";
  const amount = (value: number) => (
    <Amount amount={value} currency={currency} variant="bodyLarge" />
  );

  let message: ReactNode;
  let label: string;
  switch (alert.kind) {
    case "overAssigned":
      message = <>You assigned {amount(alert.amount)} more than you have</>;
      label = `You assigned ${spoken(alert.amount)} more than you have`;
      break;
    case "overspent": {
      const count = alert.categories.length;
      message =
        label = `Cover ${count} overspent ${count === 1 ? "category" : "categories"}`;
      break;
    }
    case "quiet":
      message = label = "Bank alerts have gone quiet";
      break;
    case "underfunded": {
      const targets = `${alert.count} ${alert.count === 1 ? "target needs" : "targets need"}`;
      message = (
        <>
          {targets} {amount(alert.needed)} more
        </>
      );
      label = `${targets} ${spoken(alert.needed)} more`;
      break;
    }
  }

  return (
    <Animated.View
      entering={FadeIn.duration(motion.duration.base)}
      exiting={FadeOut.duration(motion.duration.fast)}
      style={[
        styles.banner,
        {
          backgroundColor: danger
            ? colors.status.dangerTint
            : colors.status.warningTint,
          borderColor: colors.border.default,
        },
      ]}
      testID="attention-banner"
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        testID={`attention-banner-${alert.kind}`}
      >
        <View
          style={[styles.badge, { backgroundColor: colors.background.card }]}
        >
          <Icon
            icon={
              danger
                ? AlertCircle
                : alert.kind === "quiet"
                  ? BellOff01
                  : Target04
            }
            size="sm"
            tone={danger ? "danger" : "warning"}
          />
        </View>
        <Text variant="bodyLarge" style={styles.text}>
          {message}
        </Text>
        <Icon icon={ChevronRight} size="sm" tone="secondary" />
      </Pressable>
      {more > 0 ? (
        <>
          <Divider />
          <Pressable
            accessibilityRole="button"
            accessibilityHint="Opens Spotlight"
            onPress={onMore}
            style={({ pressed }) => [styles.more, pressed && styles.pressed]}
            testID="attention-banner-more"
          >
            <Text variant="bodyMedium" tone="secondary" style={styles.text}>
              {more} more {more === 1 ? "needs" : "need"} attention
            </Text>
            <Icon icon={ChevronRight} size="sm" tone="secondary" />
          </Pressable>
        </>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  banner: {
    borderRadius: radius.lg,
    borderCurve: "continuous",
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    padding: space[3],
  },
  more: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    minHeight: sizes.touchTarget,
    paddingHorizontal: space[3],
  },
  badge: {
    width: sizes.iconTile,
    height: sizes.iconTile,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  text: { flex: 1 },
  pressed: { opacity: 0.6 },
});
