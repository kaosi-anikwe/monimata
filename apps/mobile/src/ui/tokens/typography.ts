import type { TextStyle } from "react-native";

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

/**
 * Text styles, normalised from the design's ad-hoc line heights to about
 * 1.4× for running text. Colour is applied by the Text component, not here.
 * Amount styles use tabular figures so columns of numbers line up.
 */
export const textStyles = {
  /** Onboarding headlines ("Every kobo, accounted for."). */
  hero: {
    fontFamily: fonts.semibold,
    fontSize: 36,
    lineHeight: 40,
    letterSpacing: -0.7,
    // The design's 40 pt line leaves no room under the baseline, so Android
    // clips the last line's descenders ("grow"). The padding gives them room
    // and the margin takes it back, so layout keeps the design's line box.
    paddingBottom: 8,
    marginBottom: -8,
  },
  /** Hero balance (Ready to Assign). */
  display: {
    fontFamily: fonts.semibold,
    fontSize: 32,
    lineHeight: 40,
    letterSpacing: -0.5,
  },
  /** Amount being typed on the number pad. */
  amountEntry: {
    fontFamily: fonts.medium,
    fontSize: 36,
    lineHeight: 44,
    letterSpacing: -0.5,
  },
  /** The paywall's title ("How your free trial works"). */
  largeTitle1: {
    fontFamily: fonts.semibold,
    fontSize: 30,
    lineHeight: 35,
    letterSpacing: -0.6,
  },
  /** "Welcome, Ada! 🎉" on Your plan is ready. */
  largeTitle2: {
    fontFamily: fonts.semibold,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.56,
  },
  /** Auth and success titles. */
  title1: {
    fontFamily: fonts.bold,
    fontSize: 24,
    lineHeight: 32,
    letterSpacing: -0.3,
  },
  /** Target %, sub-hero amounts. */
  title2: {
    fontFamily: fonts.semibold,
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.3,
  },
  /** Onboarding questions. */
  title3: {
    fontFamily: fonts.semibold,
    fontSize: 20,
    lineHeight: 28,
    letterSpacing: -0.3,
  },
  /** Profile name. */
  title4: { fontFamily: fonts.semibold, fontSize: 18, lineHeight: 24 },
  /** Screen and sheet titles, section headings, primary button labels. */
  headline: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22 },
  /** Sentences under onboarding headlines. */
  lead: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 22 },
  /** Option labels, emphasised values. */
  bodyLarge: { fontFamily: fonts.medium, fontSize: 16, lineHeight: 22 },
  /** Settings and profile row labels, subtitles. */
  body: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  /** List row titles and row amounts. */
  bodyStrong: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20 },
  /** Form field values. */
  callout: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 },
  /** Row subtitles, field labels, helper text. */
  caption: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16 },
  /** Chip, badge, tab and small button labels. */
  captionStrong: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 16 },
  /** Chart captions and footnotes. */
  micro: { fontFamily: fonts.regular, fontSize: 11, lineHeight: 14 },
} as const satisfies Record<string, TextStyle>;

export type TextStyleName = keyof typeof textStyles;

/** Variants that show money: they get tabular figures. */
export const numericStyles: ReadonlySet<TextStyleName> = new Set([
  "display",
  "amountEntry",
  "title2",
]);
