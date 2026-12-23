/**
 * The app's tabs: Plan, Accounts and Reflect, as the platform's own tab bar
 * (iOS 26 tab bar, Material bottom bar). The "+" for adding a transaction is
 * Material's floating button on Android, over each tab (AddTransactionButton).
 * On iOS it's a fourth tab, given the search role so the system sets it apart
 * from the others, whose tap opens the add screen instead of switching tabs.
 */
import { useRouter } from "expo-router";
import { NativeTabs } from "expo-router/native-tabs";

import { Platform } from "react-native";

import { fonts, useTheme } from "@/ui";

export default function TabsLayout() {
  const { colors } = useTheme();
  const router = useRouter();
  return (
    <NativeTabs
      minimizeBehavior="never"
      tintColor={colors.text.primary}
      iconColor={{
        default: colors.text.secondary,
        selected: colors.text.primary,
      }}
      labelStyle={{
        default: { fontFamily: fonts.regular, color: colors.text.secondary },
        selected: { fontFamily: fonts.medium, color: colors.text.primary },
      }}
      backgroundColor={colors.background.screen}
      indicatorColor={colors.background.brandTint}
      rippleColor={colors.background.subtle}
    >
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Icon
          src={require("../../../../assets/images/tabs/plan.png")}
        />
        <NativeTabs.Trigger.Label>Plan</NativeTabs.Trigger.Label>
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
