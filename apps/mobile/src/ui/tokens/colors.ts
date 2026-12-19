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
    brandTint: p.green100, // selected options, outflow field, success cards
    inverse: p.green900,
  },
  text: {
    primary: p.green900,
    secondary: p.grey600,
    meta: p.green700, // small green captions; textMeta fails AA on white
    brand: p.green700,
    onInverse: p.white,
    onBrandCard: p.mint, // figures on the dark-green target card
    onBrandCardStrong: p.white, // titles on the dark-green target card
    onAccent: p.green900, // text on lime fills
    positive: p.green700,
    warning: p.amber700,
    danger: p.red600,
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
  gradient: {
    headerWash: ["rgba(250, 255, 246, 0.8)", "rgba(255, 255, 255, 0.8)"],
    targetCard: [p.green800, p.green700],
    progress: [p.green300, p.green500],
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
    brandTint: "rgba(168, 224, 99, 0.12)",
    inverse: p.night100,
  },
  text: {
    primary: p.night100,
    secondary: p.night300,
    meta: p.night400,
    brand: p.nightBrand,
    onInverse: p.night950,
    onBrandCard: p.mint, // figures on the dark-green target card
    onBrandCardStrong: p.white, // titles on the dark-green target card
    onAccent: p.green900,
    positive: p.nightPositive,
    warning: p.nightWarning,
    danger: p.nightDanger,
  },
  border: {
    default: p.night700,
    strong: p.night600,
    selected: p.green300,
  },
  accent: {
    lime: p.green300,
    brand: p.nightBrand,
    brandBright: p.green500,
  },
  action: {
    primaryTop: p.nightButtonTop,
    primaryBottom: p.nightButtonBottom,
    primaryBorder: p.nightButtonTop,
    onPrimary: p.green900,
    secondaryBorder: p.night700,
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
    glass: "rgba(20, 32, 20, 0.7)",
    grabber: "rgba(163, 178, 163, 0.4)",
  },
  gradient: {
    headerWash: ["rgba(26, 39, 26, 0.8)", "rgba(11, 19, 11, 0.8)"],
    targetCard: [p.green800, p.green700],
    progress: [p.green300, p.green500],
  },
};

export const colorSchemes = { light: light as ColorTokens, dark } as const;
export type ColorSchemeName = keyof typeof colorSchemes;
