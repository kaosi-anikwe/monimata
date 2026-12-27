// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Stack } from "expo-router";
import { useState } from "react";
import { Platform, ScrollView, StyleSheet } from "react-native";

import { useCategoryLabels } from "@/features/plan";
import { CategoryPicker } from "@/features/transactions/components/CategoryPicker";
import { usePlanCurrency } from "@/lib/plan/currentPlan";
import {
  ChoiceMenu,
  layout,
  ListGroup,
  ListRow,
  SettingRow,
  space,
  stackHeader,
  Text,
  useTheme,
} from "@/ui";

import { OPACITIES } from "../colors";
import { chooseCategory, setOpacity, useWidgetSettings } from "../settings";

const OPACITY_CHOICES = OPACITIES.map((value) => ({
  value,
  label: value === "100" ? "Solid" : `${value}%`,
}));

/** Widgets, from Profile: what the ones on the home screen show. */
export function WidgetsScreen() {
  const { colors } = useTheme();
  const { categoryId, opacity } = useWidgetSettings();
  const currency = usePlanCurrency();
  const category = useCategoryLabels().get(categoryId ?? "");
  const [opened, setOpened] = useState(0);
  const [picking, setPicking] = useState(false);
  return (
    <>
      <Stack.Screen options={stackHeader(colors, "Widgets")} />
      <ScrollView
        style={{ backgroundColor: colors.background.screen }}
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        testID="widgets"
      >
        <Text tone="secondary">
          See your plan from your home screen. Hold an empty spot there, choose
          Widgets, then MoniMata. Widgets always show your amounts, even with
          App lock on.
        </Text>
        <ListGroup>
          <ListRow
            title="Ready to Assign widget"
            subtitle={
              category
                ? `Shows ${[category.emoji, category.name].filter(Boolean).join(" ")}`
                : "Shows Ready to Assign"
            }
            accessory="chevron"
            onPress={() => {
              setOpened((n) => n + 1);
              setPicking(true);
            }}
            testID="widgets-category"
          />
          {/* An iPhone puts its own background behind a see-through one. */}
          {Platform.OS === "android" ? (
            <SettingRow
              title="Background"
              description="Lower lets your wallpaper show through."
              control={
                <ChoiceMenu
                  value={opacity}
                  options={OPACITY_CHOICES}
                  onChange={setOpacity}
                  accessibilityLabel="Widget background"
                  testID="widgets-opacity"
                />
              }
            />
          ) : null}
        </ListGroup>
      </ScrollView>
      <CategoryPicker
        key={opened}
        isPresented={picking}
        onDismiss={() => setPicking(false)}
        currency={currency}
        selected={categoryId}
        onPick={chooseCategory}
        none="ready"
      />
    </>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: layout.screenPadding,
    paddingTop: space[4],
    paddingBottom: space[10],
    gap: space[6],
  },
});
