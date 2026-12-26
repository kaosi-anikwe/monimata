// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { Text, space } from "@/ui";

/**
 * A report's main figure, under the time it's for, and how that changed.
 * Heard again as another month is chosen.
 */
export function Headline({
  title,
  children,
  change,
}: {
  title: string;
  children: ReactNode;
  /** "Up ₦5,000.00 since the end of Nov". */
  change?: ReactNode;
}) {
  return (
    <View style={styles.figure} accessible accessibilityLiveRegion="polite">
      <Text variant="bodyMedium" tone="secondary" testID="report-period">
        {title}
      </Text>
      {children}
      {change ? <Text testID="report-change">{change}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({ figure: { gap: space[1] } });
