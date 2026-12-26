// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { EyeOff } from "@untitledui/icons/EyeOff";
import { StyleSheet, View } from "react-native";

import { Button, IconTile, Sheet, Text, space } from "@/ui";

type Props = {
  isPresented: boolean;
  onDismiss: () => void;
  name: string;
  onConfirm: () => void;
};

/** Hide "Bills"? (Figma 112:29945). */
export function HideGroupSheet({
  isPresented,
  onDismiss,
  name,
  onConfirm,
}: Props) {
  return (
    <Sheet
      isPresented={isPresented}
      onDismiss={onDismiss}
      footer={
        <View style={styles.buttons}>
          <Button
            label="Continue"
            onPress={() => {
              onConfirm();
              onDismiss();
            }}
            testID="hide-group-confirm"
          />
          <Button label="Cancel" variant="secondary" onPress={onDismiss} />
        </View>
      }
    >
      <View style={styles.body}>
        <IconTile icon={EyeOff} />
        <Text variant="titleLarge" style={styles.center}>
          Hide “{name}”?
        </Text>
        <Text variant="bodyMedium" tone="secondary" style={styles.center}>
          Hidden categories move to a group at the bottom of your plan. You can
          show them again any time.
        </Text>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { alignItems: "center", gap: space[3], paddingTop: space[2] },
  center: { textAlign: "center" },
  buttons: { gap: space[2] },
});
