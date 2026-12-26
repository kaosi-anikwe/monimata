// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { StyleSheet } from "react-native";

import { Text } from "@/ui";

/** What's said under a picture or a video. */
export function Caption({ children }: { children: string }) {
  return (
    <Text variant="bodySmall" tone="secondary" style={styles.caption}>
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({ caption: { textAlign: "center" } });
