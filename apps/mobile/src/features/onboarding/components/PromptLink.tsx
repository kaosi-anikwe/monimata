// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Pressable, StyleSheet } from "react-native";

import { space, Text } from "@/ui";

/**
 * "Already have an account? Sign in": a quiet prompt and a strong link. The
 * whole line is the touch target, and reads as the link's label.
 */
export function PromptLink({
  prompt,
  link,
  onPress,
  disabled = false,
  align = "center",
}: {
  prompt: string;
  link: string;
  onPress?: () => void;
  disabled?: boolean;
  align?: "center" | "flex-start";
}) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={link}
      accessibilityHint={prompt}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={space[2]}
      style={({ pressed }) => [
        styles.row,
        { alignSelf: align, opacity: pressed ? 0.6 : 1 },
      ]}
    >
      <Text tone="secondary">
        {prompt}{" "}
        <Text variant="labelLarge" tone={disabled ? "secondary" : "primary"}>
          {/* Non-breaking spaces: at large text sizes the link wraps as one
              piece ("Sign in"), never split across two lines. */}
          {link.replaceAll(" ", "\u00A0")}
        </Text>
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 44, justifyContent: "center" },
});
