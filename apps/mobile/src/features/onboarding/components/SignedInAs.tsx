// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * "Signed in as ada@example.com" on the page a sign-in lands on (the
 * paywall, or the questionnaire), so the user knows which account they're
 * in. It goes once they move on.
 */
import { CheckCircle } from "@untitledui/icons/CheckCircle";
import { StyleSheet, View } from "react-native";

import { Icon, space, Text, useTheme } from "@/ui";

import { Rise } from "../stage/enter";
import { useOnboarding } from "../store";

export function SignedInAs({
  index,
  centred = false,
}: {
  /** Its place in the page's stagger. */
  index: number;
  centred?: boolean;
}) {
  const { colors } = useTheme();
  const email = useOnboarding((state) => state.signedInAs);
  if (!email) return null;
  return (
    <Rise index={index}>
      <View
        accessible
        accessibilityLabel={`Signed in as ${email}`}
        accessibilityRole="text"
        style={[styles.row, centred && styles.centred]}
      >
        <Icon icon={CheckCircle} size="sm" color={colors.text.positive} />
        {/* Two texts in a wrapping row: at large text sizes the address
            moves to its own line instead of breaking in the middle. */}
        <View style={[styles.text, centred && styles.centred]}>
          <Text variant="bodyMedium" tone="secondary">
            Signed in as
          </Text>
          <Text variant="labelLarge" tone="primary">
            {email}
          </Text>
        </View>
      </View>
    </Rise>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: space[1.5] },
  centred: { justifyContent: "center" },
  text: {
    flexShrink: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: space[1],
  },
});
