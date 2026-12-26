// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Platform, type TextStyle } from "react-native";

/**
 * Manrope is bundled as one file per weight (assets/fonts, registered by the
 * expo-font config plugin), so weight is chosen by family name and
 * `fontWeight` is never set: iOS would otherwise synthesise or fall back.
 */
export const fonts = {
  regular: "Manrope-Regular",
  medium: "Manrope-Medium",
  semibold: "Manrope-SemiBold",
  bold: "Manrope-Bold",
} as const;

/** Each platform's own fixed-width font, for code. */
export const codeFont = Platform.OS === "ios" ? "Menlo" : "monospace";

/**
 * Material 3's type scale, by its names, sizes, line heights and weights
 * (https://m3.material.io/styles/typography/type-scale-tokens), set in
 * Manrope on both platforms. Pick a style by role, as Material assigns them
 * (a list row's title is `bodyLarge`, its supporting text `bodyMedium`, a
 * button `labelLarge`); `docs/typography.md` maps the Figma text styles to
 * these and lists the roles. Colour is applied by the Text component.
 *
 * Letter spacing is Manrope's own: Material's tracking was tuned for Roboto,
 * and Manrope is already wide. Display and headline sizes keep a slight
 * tightening.
 *
 * Each style has an `…Emphasized` twin (Material 3 Expressive) for text that
 * needs more weight than its role gives: unread titles, amounts, headings
 * the design sets heavier. In Manrope that is Medium for body styles and
 * SemiBold for the rest.
 */
const scale = {
  displayLarge: { size: 57, line: 64, weight: "regular", tracking: -0.5 },
  displayMedium: { size: 45, line: 52, weight: "regular", tracking: -0.5 },
  displaySmall: { size: 36, line: 44, weight: "regular", tracking: -0.5 },
  headlineLarge: { size: 32, line: 40, weight: "regular", tracking: -0.3 },
  headlineMedium: { size: 28, line: 36, weight: "regular", tracking: -0.3 },
  headlineSmall: { size: 24, line: 32, weight: "regular", tracking: -0.3 },
  titleLarge: { size: 22, line: 28, weight: "regular", tracking: 0 },
  titleMedium: { size: 16, line: 24, weight: "medium", tracking: 0 },
  titleSmall: { size: 14, line: 20, weight: "medium", tracking: 0 },
  bodyLarge: { size: 16, line: 24, weight: "regular", tracking: 0 },
  bodyMedium: { size: 14, line: 20, weight: "regular", tracking: 0 },
  bodySmall: { size: 12, line: 16, weight: "regular", tracking: 0 },
  labelLarge: { size: 14, line: 20, weight: "medium", tracking: 0 },
  labelMedium: { size: 12, line: 16, weight: "medium", tracking: 0 },
  labelSmall: { size: 11, line: 16, weight: "medium", tracking: 0 },
} as const satisfies Record<
  string,
  { size: number; line: number; weight: keyof typeof fonts; tracking: number }
>;

type BaseStyle = keyof typeof scale;
export type TextStyleName = BaseStyle | `${BaseStyle}Emphasized`;

const emphasized = (name: BaseStyle): keyof typeof fonts =>
  name.startsWith("body") ? "medium" : "semibold";

const style = (
  { size, line, tracking }: (typeof scale)[BaseStyle],
  weight: keyof typeof fonts,
): TextStyle => ({
  fontFamily: fonts[weight],
  fontSize: size,
  lineHeight: line,
  letterSpacing: tracking,
});

export const textStyles = Object.fromEntries(
  (Object.keys(scale) as BaseStyle[]).flatMap((name) => [
    [name, style(scale[name], scale[name].weight)],
    [`${name}Emphasized`, style(scale[name], emphasized(name))],
  ]),
) as Record<TextStyleName, TextStyle>;
