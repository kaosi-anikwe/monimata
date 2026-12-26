// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/** Development builds only: links to the design-system gallery, the data-layer
 * check and the Streak's celebrations. */
import { Link } from "expo-router";
import { StyleSheet, View } from "react-native";

import { Text, space } from "@/ui";

export function DevLinks() {
  if (!__DEV__) return null;
  return (
    <View style={styles.links}>
      <Link href="/dev/ui-gallery">
        <Text variant="titleMedium" tone="brand">
          Open UI gallery
        </Text>
      </Link>
      <Link href="/dev/data">
        <Text variant="titleMedium" tone="brand">
          Open data layer
        </Text>
      </Link>
      <Link href="/dev/streak">
        <Text variant="titleMedium" tone="brand">
          Open Streak
        </Text>
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  links: { alignItems: "center", gap: space[4] },
});
