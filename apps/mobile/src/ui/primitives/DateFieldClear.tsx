// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Pressable, StyleSheet } from "react-native";

import { space } from "../tokens";
import { Text } from "./Text";

/** "Clear date" under an optional DateField; shared by both platforms' files. */
export function ClearDate({
  onPress,
  testID,
}: {
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      hitSlop={space[2]}
      onPress={onPress}
      style={styles.clear}
      testID={testID}
    >
      <Text variant="labelLarge" tone="brand">
        Clear date
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  clear: { alignSelf: "flex-end" },
});
