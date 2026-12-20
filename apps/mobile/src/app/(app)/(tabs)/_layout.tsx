/**
 * The app's tabs: Plan, Accounts and Reflect, as the platform's own tab bar
 * (iOS 26 tab bar, Material bottom bar). The "+" for adding a transaction is
 * our own button beside it (Q77) and arrives with Transactions.
 */
import { NativeTabs } from "expo-router/native-tabs";

import { fonts, useTheme } from "@/ui";

export default function TabsLayout() {
  const { colors } = useTheme();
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
    </NativeTabs>
  );
}
