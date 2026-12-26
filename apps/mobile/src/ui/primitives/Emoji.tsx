// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Platform, Text as RNText, StyleSheet } from "react-native";

export type EmojiProps = {
  /** The emoji the user picked for a category. */
  emoji: string;
  /** The square it sits centred in, e.g. a ring's size. */
  box: number;
  /** Glyph size; defaults to just under half the box. */
  size?: number;
};

/**
 * A category emoji, centred in a fixed square (a progress ring, a tile).
 *
 * It's drawn in the system font, not Manrope: emoji glyphs come from the
 * system emoji font, and laying them out on Manrope's line metrics puts
 * them visibly low. Like an icon, it keeps its size at large text sizes,
 * since the shape around it doesn't grow; the category's name carries the
 * meaning, so screen readers skip it.
 */
export function Emoji({
  emoji,
  box,
  size = Math.round(box * 0.45),
}: EmojiProps) {
  return (
    <RNText
      accessible={false}
      importantForAccessibility="no"
      allowFontScaling={false}
      style={[
        styles.emoji,
        { width: box, height: box, fontSize: size, lineHeight: box },
      ]}
    >
      {emoji}
    </RNText>
  );
}

const styles = StyleSheet.create({
  emoji: {
    textAlign: "center",
    ...Platform.select({
      android: { includeFontPadding: false, textAlignVertical: "center" },
    }),
  },
});
