import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";

import { useTheme } from "@/ui";

import { PaywallPage } from "../pages/PaywallPage";

/**
 * The paywall, for someone already in the app on another's subscription: to
 * have a plan of their own, or open one that's locked.
 */
export function SubscribeScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  return (
    <View
      style={[styles.screen, { backgroundColor: colors.background.screen }]}
      testID="subscribe"
    >
      <PaywallPage onClose={() => router.back()} />
    </View>
  );
}

const styles = StyleSheet.create({ screen: { flex: 1 } });
