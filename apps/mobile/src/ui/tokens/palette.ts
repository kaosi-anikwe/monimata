// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Raw colour values. Components never read these directly: they read the
 * semantic roles in `colors.ts`, which pick from this palette per scheme.
 *
 * Light values come from the Figma "MoniMata Brand" variables and the values
 * the polished screens actually use (see docs/figma-audit.md). Figma has no
 * dark mode; the `night*` values are ours. Dark surfaces, borders and grey
 * text are near-neutral (the same cool ink as the light theme's greys), so
 * green appears only where it means something: brand text, money states,
 * selection and progress. Text values pass WCAG AA.
 */
export const palette = {
  // Brand greens (Figma "MoniMata Brand")
  green900: "#0D1F0D", // darkGreen, textPrimary
  green800: "#1A3A1A", // darkGreenMid
  green700: "#2D6A2D", // brand
  green500: "#4CAF50", // brandBright
  green400: "#79D77D", // auth header gradient start
  green300: "#A8E063", // lime
  green200: "#CAE8B4", // surfaceHigh
  green150: "#E0F2D0", // surfaceElevated
  green100: "#EEF9E4", // surface
  green50: "#F5F9F0", // background
  mint: "#CAFFC9", // text on the dark-green target card
  limeGlow: "#D0FF95", // the glow behind the Welcome logo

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

  // Charts (Everyday Spendings)
  slate500: "#7C8DA6",
  slate300: "#A9B6C9",

  // Status
  amber500: "#EA9C2D", // overspent fills and progress
  amber700: "#9A6200", // overspent text (AA on white)
  amber50: "#FFF1D6",
  red600: "#C62F2F",
  red50: "#FDE7E7",

  // Dark scheme: neutrals
  night950: "#101011", // screen
  night900: "#1A1A1C", // card, sheet
  night850: "#242426", // subtle surface
  night800: "#2C2C2F", // track, border
  night600: "#48484C", // strong border
  night300: "#A6A6AB", // secondary text
  night200: "#DEDEE1", // primary button, lower edge
  night100: "#F4F4F5", // primary text, primary button

  // Dark scheme: colour
  nightBrand: "#8FD18F", // brand text, links, meta captions
  nightPositive: "#7BCB7E",
  nightWarning: "#F2B35C",
  nightDanger: "#F07A7A",
} as const;
