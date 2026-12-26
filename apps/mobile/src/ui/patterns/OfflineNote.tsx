// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { WifiOff } from "@untitledui/icons/WifiOff";
import { StyleSheet, View } from "react-native";

import { Icon } from "../primitives/Icon";
import { Text } from "../primitives/Text";
import { space } from "../tokens";

/** Says that what's on screen was saved earlier: "Offline. These are your last saved figures." */
export function OfflineNote({ children }: { children: string }) {
  return (
    <View style={styles.row} accessible>
      <Icon icon={WifiOff} size="xs" tone="secondary" />
      <Text variant="bodyMedium" tone="secondary" style={styles.text}>
        {children}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: space[1.5] },
  text: { flexShrink: 1 },
});
