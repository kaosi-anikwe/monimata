/**
 * Raw colour values. Components never read these directly: they read the
 * semantic roles in `colors.ts`, which pick from this palette per scheme.
 *
 * Light values come from the Figma "MoniMata Brand" variables and the values
 * the polished screens actually use (see docs/figma-audit.md). Figma has no
 * dark mode; the `night*` values are ours, chosen to keep the brand greens and
 * pass WCAG AA for text.
 */
export const palette = {
  // Brand greens (Figma "MoniMata Brand")
  green900: "#0D1F0D", // darkGreen, textPrimary
  green800: "#1A3A1A", // darkGreenMid
  green700: "#2D6A2D", // brand
  green500: "#4CAF50", // brandBright
  green300: "#A8E063", // lime
  green200: "#CAE8B4", // surfaceHigh
  green150: "#E0F2D0", // surfaceElevated
  green100: "#EEF9E4", // surface
  green50: "#F5F9F0", // background
  mint: "#CAFFC9", // text on the dark-green target card

  // Neutrals (screens use these, unbound to variables)
  white: "#FFFFFF",
  grey50: "#F9F9F9",
  grey100: "#F4F4F4",
  grey200: "#E9EAEB",
  grey500: "#939393",
  grey600: "#535862",
  grey700: "#414651",
  ink800: "#2B2B2C",
  ink900: "#101011",
  black: "#000000",

  // Status
  amber500: "#EA9C2D", // overspent fills and progress
  amber700: "#9A6200", // overspent text (AA on white)
  amber50: "#FFF1D6",
  red600: "#C62F2F",
  red50: "#FDE7E7",

  // Dark scheme
  night950: "#0B130B", // screen
  night900: "#142014", // card, sheet
  night850: "#1A271A", // subtle surface
  night800: "#223022", // track
  night700: "#263526", // border
  night600: "#33463A", // strong border
  night100: "#EEF5EA", // primary text
  night300: "#A3B2A3", // secondary text
  night400: "#7E937E", // meta text
  nightBrand: "#8FD18F", // brand text and links
  nightPositive: "#7BCB7E",
  nightWarning: "#F2B35C",
  nightDanger: "#F07A7A",
  nightButtonTop: "#EEF5EA",
  nightButtonBottom: "#D9E2D4",
} as const;
