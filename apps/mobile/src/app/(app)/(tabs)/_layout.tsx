// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The app's tabs: Plan, Transactions, Accounts and Reflect, as the platform's
 * own tab bar (iOS 26 tab bar, Material bottom bar). The "+" for adding a
 * transaction is Material's floating button on Android, over each tab
 * (AddTransactionButton).
 * On iOS it's a tab too, given the search role so the system sets it apart
 * from the others, whose tap opens the add screen instead of switching tabs.
 */
import { useRouter } from "expo-router";
import { NativeTabs } from "expo-router/native-tabs";
import { Platform, useWindowDimensions } from "react-native";

import { useReviewCount } from "@/features/review";
import { fonts, useTheme } from "@/ui";

/** Material's size for a tab's name (`labelMedium`). */
const LABEL_SIZE = 12;

export default function TabsLayout() {
  const { colors } = useTheme();
  const router = useRouter();
  const toReview = useReviewCount();
  const { fontScale } = useWindowDimensions();
  // Material's tab bar and iOS's keep their labels' size when the user makes
  // text larger, so that every name fits; Android's needs telling.
  const fontSize =
    Platform.OS === "android" ? LABEL_SIZE / fontScale : undefined;
  return (
    <NativeTabs
      minimizeBehavior="never"
      tintColor={colors.text.primary}
      iconColor={{
        default: colors.text.secondary,
        selected: colors.text.primary,
      }}
      labelStyle={{
        default: {
          fontFamily: fonts.regular,
          color: colors.text.secondary,
          fontSize,
        },
        selected: {
          fontFamily: fonts.medium,
          color: colors.text.primary,
          fontSize,
        },
      }}
      backgroundColor={colors.background.screen}
      indicatorColor={colors.background.brandTint}
      badgeBackgroundColor={colors.accent.lime}
      badgeTextColor={colors.text.onAccent}
      rippleColor={colors.background.subtle}
      // From four tabs up, Android names only the selected one unless told to.
      labelVisibilityMode="labeled"
    >
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Icon
          src={require("../../../../assets/images/tabs/plan.png")}
        />
        <NativeTabs.Trigger.Label>Plan</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="transactions">
        <NativeTabs.Trigger.Icon
          src={require("../../../../assets/images/tabs/transactions.png")}
        />
        <NativeTabs.Trigger.Label>Transactions</NativeTabs.Trigger.Label>
        {toReview > 0 ? (
          <NativeTabs.Trigger.Badge>
            {toReview > 99 ? "99+" : String(toReview)}
          </NativeTabs.Trigger.Badge>
        ) : null}
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="accounts">
        <NativeTabs.Trigger.Icon
          src={require("../../../../assets/images/tabs/accounts.png")}
        />
        <NativeTabs.Trigger.Label>Accounts</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="reflect">
        <NativeTabs.Trigger.Icon
          src={require("../../../../assets/images/tabs/reflect.png")}
        />
        <NativeTabs.Trigger.Label>Reflect</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      {Platform.OS === "ios" ? (
        <NativeTabs.Trigger
          name="add"
          role="search"
          // Still told of the tap, but doesn't switch to it.
          disabled
          accessibilityLabel="Add transaction"
          listeners={{ tabPress: () => router.push("/add-transaction") }}
          testID="add-transaction"
        >
          <NativeTabs.Trigger.Icon sf="plus" />
          <NativeTabs.Trigger.Label>Add</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      ) : null}
    </NativeTabs>
  );
}
