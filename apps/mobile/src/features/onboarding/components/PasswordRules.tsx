// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { CheckCircle } from "@untitledui/icons/CheckCircle";
import { Circle } from "@untitledui/icons/Circle";
import { StyleSheet, View } from "react-native";

import { passwordRules } from "@/lib/auth/passwords";
import { Icon, space, Text } from "@/ui";

/** The hub's four password rules as a live checklist */
export function PasswordRules({ password }: { password: string }) {
  return (
    <View style={styles.list} accessibilityLabel="Password rules">
      {passwordRules.map((rule) => {
        const met = rule.test(password);
        return (
          <View
            key={rule.id}
            style={styles.row}
            accessible
            accessibilityLabel={`${rule.label}, ${met ? "done" : "not yet"}`}
          >
            <Icon
              icon={met ? CheckCircle : Circle}
              size="sm"
              tone={met ? "positive" : "secondary"}
            />
            <Text variant="bodySmall" tone={met ? "positive" : "secondary"}>
              {rule.label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: space[1.5] },
  row: { flexDirection: "row", alignItems: "center", gap: space[2] },
});
