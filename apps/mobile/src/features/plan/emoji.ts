// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Emojis for a category. Neither platform lets an app open the emoji
 * keyboard, so the picker offers these, and a field that takes any one emoji
 * typed from the keyboard.
 */

/** Common budget categories, roughly bills, living, getting about, life. */
// prettier-ignore
export const CATEGORY_EMOJIS = [
  "🏠", "💡", "💧", "📶", "📱", "🔥", "🧾", "🛡️",
  "🛒", "🍲", "🍽️", "☕", "🍺", "🚌", "⛽", "🚗",
  "✈️", "🏥", "💊", "💇", "👕", "👶", "🎓", "📚",
  "🎁", "🙏", "🎉", "🎬", "🎮", "🏋️", "🐶", "🧹",
  "💳", "🏦", "💰", "📈", "🏖️", "💍", "🛠️", "📦",
] as const;

// One grapheme that is an emoji: a pictographic character with its
// modifiers, joiners and variation selectors, or a flag (two regional
// indicators), or a keycap.
const EMOJI =
  /(?:\p{Regional_Indicator}{2}|[#*0-9]\uFE0F?\u20E3|\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})*(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})*)*)/gu;

/** The last emoji in what was typed, or null when there is none. */
export function lastEmoji(text: string): string | null {
  const found = text.match(EMOJI);
  return found ? found[found.length - 1]! : null;
}
