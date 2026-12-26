// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { StyleSheet } from "react-native";

import { space, Text } from "@/ui";

/** A form's error, announced when it appears. Takes no room when empty. */
export function FormMessage({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <Text
      variant="bodyMedium"
      tone="danger"
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
      style={styles.message}
    >
      {message}
    </Text>
  );
}

const styles = StyleSheet.create({
  message: { textAlign: "center", marginTop: space[1] },
});
