// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { StyleSheet, View } from "react-native";

import { Text, space } from "@/ui";

/** What a report's figures mean, under all of them. */
export function Understanding({
  title,
  paragraphs,
}: {
  title: string;
  paragraphs: readonly string[];
}) {
  return (
    <View style={styles.section}>
      <Text variant="titleMedium" accessibilityRole="header">
        {title}
      </Text>
      {paragraphs.map((paragraph) => (
        <Text key={paragraph} variant="bodyMedium" tone="secondary">
          {paragraph}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ section: { gap: space[2] } });
