// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useLocalSearchParams, useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";

import { useTheme } from "@/ui";

import { PaywallPage } from "../pages/PaywallPage";

/**
 * The paywall, for someone already in the app on another's subscription: to
 * have a plan of their own, or open one that's locked (`plan`).
 */
export function SubscribeScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { plan } = useLocalSearchParams<{ plan?: string }>();
  return (
    <View
      style={[styles.screen, { backgroundColor: colors.background.screen }]}
      testID="subscribe"
    >
      <PaywallPage onClose={() => router.back()} opens={plan} />
    </View>
  );
}

const styles = StyleSheet.create({ screen: { flex: 1 } });
