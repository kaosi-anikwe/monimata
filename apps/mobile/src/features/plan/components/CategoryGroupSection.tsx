// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { BudgetGroup } from "@monimata/shared-types";
import { ChevronDown } from "@untitledui/icons/ChevronDown";
import { Fragment, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, {
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  withTiming,
} from "react-native-reanimated";

import { spokenMoney } from "@/lib/money/format";
import { useAmountsHidden } from "@/lib/preferences/amounts";
import { Amount, Card, Divider, Icon, Text, motion, sizes, space } from "@/ui";

import type { CategoryView } from "../store";
import { CategoryRow } from "./CategoryRow";

type Props = {
  group: BudgetGroup;
  currency: string;
  /** The month shown, so a new month's figures don't roll. */
  month: string;
  collapsed: boolean;
  onToggle: () => void;
  view: CategoryView;
  /** Opens a category's detail. */
  onOpenCategory?: (categoryId: string) => void;
};

/**
 * A category group in the Plan: a header that collapses it, with the
 * group's Available, over a card of its categories.
 */
export function CategoryGroupSection({
  group,
  currency,
  month,
  collapsed,
  onToggle,
  view,
  onOpenCategory,
}: Props) {
  const hidden = useAmountsHidden((state) => state.hidden);
  // Only a group the user opens or closes fades; on first draw, and when the
  // system redraws (a text-size change), the cards are simply there.
  const [toggled, setToggled] = useState(false);
  // The Plan passes only what it lists (`planSections`).
  const categories = group.categories;
  const chevron = useAnimatedStyle(() => ({
    transform: [
      {
        rotate: withTiming(collapsed ? "-90deg" : "0deg", {
          duration: motion.duration.fast,
        }),
      },
    ],
  }));

  return (
    <View style={styles.section}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: !collapsed }}
        accessibilityLabel={`${group.name}, Available ${hidden ? "amount hidden" : spokenMoney(group.available, currency)}`}
        accessibilityHint={
          collapsed ? "Shows its categories" : "Hides its categories"
        }
        onPress={() => {
          setToggled(true);
          onToggle();
        }}
        style={({ pressed }) => [styles.header, pressed && styles.pressed]}
        testID={`group-${group.id}`}
      >
        <Animated.View style={chevron}>
          <Icon icon={ChevronDown} size="sm" tone="secondary" />
        </Animated.View>
        <Text variant="titleMedium" style={styles.name} numberOfLines={1}>
          {group.name}
        </Text>
        <Amount
          amount={group.available}
          currency={currency}
          variant="bodyMedium"
          tone="secondary"
        />
      </Pressable>
      {!collapsed && categories.length > 0 && (
        <Animated.View
          entering={toggled ? FadeIn.duration(motion.duration.fast) : undefined}
          exiting={FadeOut.duration(motion.duration.fast)}
        >
          <Card style={styles.card}>
            {categories.map((category, index) => (
              <Fragment key={category.id}>
                {index > 0 && <Divider />}
                <CategoryRow
                  category={category}
                  currency={currency}
                  month={month}
                  view={view}
                  onPress={
                    onOpenCategory
                      ? () => onOpenCategory(category.id)
                      : undefined
                  }
                />
              </Fragment>
            ))}
          </Card>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space[3] },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[2],
    minHeight: sizes.touchTarget,
  },
  pressed: { opacity: 0.6 },
  name: { flex: 1 },
  card: { gap: space[3], paddingVertical: space[3] },
});
