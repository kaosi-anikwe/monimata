// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { palette as p } from "./palette";

/**
 * Semantic colour roles, one set per scheme. Both sets have the same shape,
 * so a component written against `ColorTokens` works in light and dark.
 *
 * Text roles pass WCAG AA (4.5:1) on the surfaces they sit on. Bright status
 * colours (`*Fill`) are for bars, rings and badges, never for body text.
 */
const light = {
  background: {
    screen: p.white,
    sheet: p.white,
    card: p.white,
    subtle: p.grey50, // icon tiles, stat tiles, settings profile card
    track: p.grey100, // progress tracks
    container: p.grey100, // rows of a list, on the screen
    tile: p.grey100, // the circle that leads a plain row
    headerTop: "#FBFFF8", // the Plan's wash (gradient.headerWash) at its top
    brandTint: p.green100, // selected options, outflow field, success cards
    inverse: p.green900,
  },
  text: {
    primary: p.green900,
    secondary: p.grey600,
    meta: p.green700, // small green captions; textMeta fails AA on white
    brand: p.green700,
    onInverse: p.white,
    inverseAction: p.green300, // a snackbar's action on the inverse surface
    onBrandCard: p.mint, // figures on the dark-green target card
    onBrandCardStrong: p.white, // titles on the dark-green target card
    onAccent: p.green900, // text on lime fills
    positive: p.green700,
    warning: p.amber700,
    danger: p.red600,
    onDanger: p.white, // on danger fills (a swiped-away row's backing)
  },
  border: {
    default: p.grey200,
    strong: p.grey500,
    selected: p.green300,
  },
  accent: {
    lime: p.green300, // selected chips and segments, switches, FAB, progress
    brand: p.green700,
    brandBright: p.green500,
  },
  action: {
    primaryTop: p.ink900,
    primaryBottom: p.ink800,
    primaryBorder: p.ink900,
    onPrimary: p.white,
    secondaryBorder: p.grey200,
    onSecondary: p.grey600,
  },
  status: {
    positiveFill: p.green500,
    positiveTint: "rgba(168, 224, 99, 0.12)",
    warningFill: p.amber500,
    warningTint: "rgba(234, 156, 45, 0.12)",
    dangerFill: p.red600,
    dangerTint: p.red50,
  },
  overlay: {
    scrim: "rgba(13, 31, 13, 0.32)",
    glass: "rgba(255, 255, 255, 0.7)",
    grabber: "rgba(117, 117, 117, 0.3)",
  },
  /**
   * Series colours for charts, in order (Everyday Spendings' gauge and
   * bars). An overspent series uses `status.warningFill` instead.
   */
  chart: {
    series: [p.slate500, p.green300, p.green700, p.ink800, p.grey500],
  },
  gradient: {
    headerWash: ["rgba(250, 255, 246, 0.8)", "rgba(255, 255, 255, 0.8)"],
    targetCard: [p.green800, p.green700],
    progress: [p.green300, p.green500],
  },
  /** The Streak's flame: its body, top to bottom, its core, and the sparks
   * and glow it gives off as it lights. It's unlit until today counts. */
  streak: {
    flame: [p.green300, p.green500],
    core: p.green100,
    unlit: p.grey500,
    unlitCore: p.grey200,
    sparks: [p.green300, p.green500, p.amber500],
    glow: p.green300,
  },
  /** The onboarding stage: splash, Welcome and the auth header. */
  onboarding: {
    splash: p.green500, // matches the native splash (app.json)
    // Figma runs lime from -15%; this is the colour at 0%.
    welcome: ["#B3E477", p.white],
    authHeader: [p.green400, p.green300],
    onHeader: p.white, // the back chevron on the auth header
    // Radial glows: centre colour, then the same colour fully transparent.
    glow: [p.limeGlow, "rgba(208, 255, 149, 0)"],
    glowCore: ["rgba(255, 255, 255, 0.55)", "rgba(255, 255, 255, 0)"],
    panelEdge: p.green300,
    pagerActive: p.green900,
    pagerIdle: p.green200,
    /** Building your plan: lime fading down the top of the page. */
    buildingWash: ["rgba(168, 224, 99, 0.18)", "rgba(168, 224, 99, 0)"],
    /** The social-proof card: its speech bubble, rings and avatars. */
    proof: {
      bubble: [p.green500, p.green700, p.green800],
      onBubble: p.white,
      onBubbleMuted: p.green100,
      ring: "rgba(202, 232, 180, 0.3)",
      outline: p.white,
      avatars: [
        [p.green200, p.green300],
        [p.green300, p.green500],
        ["#FFF1D6", p.green300],
        [p.green150, p.green500],
      ],
      stickerTop: [p.green500, p.green700],
      stickerText: p.green700,
      stickerFace: p.white,
    },
    /** The intro illustrations' cards, rings and glows. */
    art: {
      card: p.white,
      cardBorder: p.green150,
      tile: p.green100,
      warningTile: p.amber50,
      warningIcon: p.amber700,
      title: p.green900,
      subtitle: p.grey600,
      ringOuter: ["rgba(238, 249, 228, 0.2)", p.green100],
      ringInner: ["rgba(202, 232, 180, 0.3)", "rgba(202, 232, 180, 0.66)"],
      haze: "rgba(202, 232, 180, 0.8)",
      shadow: "rgba(13, 38, 13, 0.13)",
    },
    /** The paywall's trial timeline (Figma 74:19163). */
    paywall: {
      track: p.green100,
      trackBorder: p.green200,
      icon: p.green700,
      /** The tail fading down under the track. */
      tail: ["rgba(168, 224, 99, 0.9)", "rgba(255, 255, 255, 0)"],
    },
    /** "Your plan is ready" (Figma 74:19496): glow, rings and confetti. */
    ready: {
      glow: p.green200,
      ring: p.green200,
      confetti: [p.green500, p.green300, p.amber700, p.green700],
      pillShadow: "rgba(13, 38, 13, 0.08)",
      check: p.green300,
      onCheck: p.green900,
    },
  },
} as const;

type Widen<T> = {
  [K in keyof T]: T[K] extends readonly string[]
    ? readonly string[]
    : T[K] extends object
      ? Widen<T[K]>
      : string;
};
export type ColorTokens = Widen<typeof light>;

const dark: ColorTokens = {
  background: {
    screen: p.night950,
    sheet: p.night900,
    card: p.night900,
    subtle: p.night850,
    track: p.night800,
    container: p.night900,
    tile: p.night800,
    headerTop: "#18181A",
    brandTint: "rgba(168, 224, 99, 0.12)",
    inverse: p.night100,
  },
  text: {
    primary: p.night100,
    secondary: p.night300,
    meta: p.nightBrand, // as in light, meta captions are the brand green
    brand: p.nightBrand,
    onInverse: p.night950,
    inverseAction: p.green700,
    onBrandCard: p.mint, // figures on the dark-green target card
    onBrandCardStrong: p.white, // titles on the dark-green target card
    onAccent: p.green900,
    positive: p.nightPositive,
    warning: p.nightWarning,
    danger: p.nightDanger,
    onDanger: p.night950,
  },
  border: {
    default: p.night800,
    strong: p.night600,
    selected: p.green300,
  },
  accent: {
    lime: p.green300,
    brand: p.nightBrand,
    brandBright: p.green500,
  },
  action: {
    // The light theme's ink button, inverted: near-white with ink text
    primaryTop: p.night100,
    primaryBottom: p.night200,
    primaryBorder: p.night100,
    onPrimary: p.night950,
    secondaryBorder: p.night800,
    onSecondary: p.night300,
  },
  status: {
    positiveFill: p.green500,
    positiveTint: "rgba(168, 224, 99, 0.16)",
    warningFill: p.amber500,
    warningTint: "rgba(234, 156, 45, 0.16)",
    dangerFill: p.nightDanger,
    dangerTint: "rgba(240, 122, 122, 0.16)",
  },
  overlay: {
    scrim: "rgba(0, 0, 0, 0.55)",
    glass: "rgba(26, 26, 28, 0.7)",
    grabber: "rgba(166, 166, 171, 0.4)",
  },
  chart: {
    series: [p.slate300, p.green300, p.nightPositive, p.night200, p.night600],
  },
  gradient: {
    headerWash: ["rgba(26, 26, 28, 0.8)", "rgba(16, 16, 17, 0.8)"],
    targetCard: [p.green800, p.green700],
    progress: [p.green300, p.green500],
  },
  streak: {
    flame: [p.green300, p.green500],
    core: p.green100,
    unlit: p.grey500,
    unlitCore: p.night600,
    sparks: [p.green300, p.green500, p.nightWarning],
    glow: p.green500,
  },
  onboarding: {
    splash: p.green900, // matches the native dark splash (app.json)
    welcome: [p.green800, p.night950],
    authHeader: [p.green800, p.green700],
    onHeader: p.white,
    glow: ["rgba(168, 224, 99, 0.22)", "rgba(168, 224, 99, 0)"],
    glowCore: ["rgba(202, 232, 180, 0.12)", "rgba(202, 232, 180, 0)"],
    panelEdge: "rgba(168, 224, 99, 0.5)",
    pagerActive: p.green300,
    pagerIdle: p.night800,
    buildingWash: ["rgba(168, 224, 99, 0.12)", "rgba(168, 224, 99, 0)"],
    proof: {
      bubble: [p.green500, p.green700, p.green800],
      onBubble: p.white,
      onBubbleMuted: p.green100,
      ring: "rgba(168, 224, 99, 0.12)",
      outline: p.night900,
      avatars: [
        [p.green200, p.green300],
        [p.green300, p.green500],
        ["#FFF1D6", p.green300],
        [p.green150, p.green500],
      ],
      stickerTop: [p.green500, p.green700],
      stickerText: p.green700,
      stickerFace: p.night100,
    },
    art: {
      card: p.night900,
      cardBorder: p.night800,
      tile: p.night850,
      warningTile: "rgba(242, 179, 92, 0.16)",
      warningIcon: p.nightWarning,
      title: p.night100,
      subtitle: p.night300,
      ringOuter: ["rgba(168, 224, 99, 0.02)", "rgba(168, 224, 99, 0.08)"],
      ringInner: ["rgba(168, 224, 99, 0.05)", "rgba(168, 224, 99, 0.14)"],
      haze: "rgba(168, 224, 99, 0.16)",
      shadow: "rgba(0, 0, 0, 0.4)",
    },
    paywall: {
      // Solid (lime over the screen's colour), so the tail that starts behind
      // the track doesn't show through it.
      track: "#1F2519",
      trackBorder: "#40522B",
      icon: p.green300,
      tail: ["rgba(168, 224, 99, 0.5)", "rgba(16, 16, 17, 0)"],
    },
    ready: {
      glow: "rgba(168, 224, 99, 0.22)",
      ring: "rgba(168, 224, 99, 0.3)",
      confetti: [p.green500, p.green300, p.amber500, p.green400],
      pillShadow: "rgba(0, 0, 0, 0.4)",
      check: p.green300,
      onCheck: p.green900,
    },
  },
};

export const colorSchemes = { light: light as ColorTokens, dark } as const;
export type ColorSchemeName = keyof typeof colorSchemes;
