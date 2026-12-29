// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { useSaysChecked } from "@/lib/a11y/useSaysChecked";
import {
  Emoji,
  Text,
  TextField,
  radius,
  selectionFeedback,
  sizes,
  space,
  useTheme,
} from "@/ui";

import { CATEGORY_EMOJIS, lastEmoji } from "../emoji";

type Props = {
  value: string | null;
  onChange: (emoji: string) => void;
};

/**
 * A category's emoji: a grid of common ones, and "Any emoji", which
 * keeps the emoji typed last from the keyboard.
 */
export function EmojiPicker({ value, onChange }: Props) {
  const [typed, setTyped] = useState("");
  return (
    <View style={styles.picker}>
      <View accessibilityRole="radiogroup" style={styles.grid}>
        {CATEGORY_EMOJIS.map((emoji) => (
          <Choice
            key={emoji}
            emoji={emoji}
            selected={emoji === value}
            onPress={() => onChange(emoji)}
          />
        ))}
      </View>
      <TextField
        label="Any emoji"
        placeholder="Type one from your keyboard"
        value={typed}
        onChangeText={(text) => {
          const emoji = lastEmoji(text);
          setTyped(emoji ?? "");
          if (emoji) onChange(emoji);
        }}
        autoCorrect={false}
        testID="emoji-any"
      />
      {value && !CATEGORY_EMOJIS.includes(value as never) ? (
        <Text variant="bodySmall" tone="secondary">
          Using {value}
        </Text>
      ) : null}
    </View>
  );
}

function Choice({
  emoji,
  selected,
  onPress,
}: {
  emoji: string;
  selected: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const saysChecked = useSaysChecked(selected);
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={emoji}
      accessibilityState={{ checked: selected }}
      onPress={() => {
        saysChecked();
        selectionFeedback();
        onPress();
      }}
      style={({ pressed }) => [
        styles.cell,
        {
          backgroundColor: selected
            ? colors.background.brandTint
            : colors.background.subtle,
          borderColor: selected ? colors.border.selected : "transparent",
        },
        pressed && styles.pressed,
      ]}
      testID={`emoji-${emoji}`}
    >
      <Emoji emoji={emoji} box={sizes.touchTarget} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  picker: { gap: space[4] },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space[2] },
  cell: {
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: { opacity: 0.6 },
});
