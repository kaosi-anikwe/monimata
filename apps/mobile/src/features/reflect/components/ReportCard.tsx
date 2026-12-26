// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { ChevronRight } from "@untitledui/icons/ChevronRight";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { Card, Icon, Text, space } from "@/ui";

type Props = {
  title: string;
  /** Everything on it, heard as one. */
  accessibilityLabel: string;
  onPress: () => void;
  children: ReactNode;
  testID?: string;
};

/** A report in brief on the Reflect tab. A tap opens all of it. */
export function ReportCard({
  title,
  accessibilityLabel,
  onPress,
  children,
  testID,
}: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      testID={testID}
    >
      {({ pressed }) => (
        <Card style={[styles.card, pressed && styles.pressed]}>
          <View style={styles.header}>
            <Text variant="titleMedium" style={styles.title}>
              {title}
            </Text>
            <Icon icon={ChevronRight} size="md" tone="secondary" />
          </View>
          {children}
        </Card>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { gap: space[3] },
  pressed: { opacity: 0.6 },
  header: { flexDirection: "row", alignItems: "center", gap: space[2] },
  title: { flex: 1 },
});
