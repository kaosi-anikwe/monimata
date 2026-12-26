// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Where each stage element sits for each page, and how it gets there.
 * apps/mobile/docs/onboarding-motion.md explains the choices; the numbers
 * live here.
 *
 * Positions come from the 402 × 874 Figma frames. Sizes and horizontal
 * offsets scale with `k` (the frame fitted to the screen); vertical positions
 * scale with the screen's height, so the composition keeps its proportions.
 */
import { coins, LOGO_BASE, SPLASH_LOGO } from "./art";

export type PoseName =
  | "splash"
  | "welcome"
  | "intro"
  | "auth"
  /** The questionnaire: a plain page under the progress header. */
  | "question"
  /** "Let's build your plan": the logo back in the middle. */
  | "build"
  /** "Building your plan": the logo breathes over a lime wash. */
  | "building";

export type Frame = {
  width: number;
  height: number;
  /** Safe-area insets. */
  top: number;
  bottom: number;
};

export type ElementPose = {
  x: number;
  y: number;
  scale: number;
  rotate: number;
  opacity: number;
};

export type StagePose = {
  /** Layers over the Welcome gradient; 1 shows the layer. */
  backdrop: { auth: number; plain: number; building: number; splash: number };
  glow: number;
  /** `breathe`: the logo swells and settles on a loop (Building). */
  logo: ElementPose & { shadow: number; breathe: boolean };
  coins: ElementPose[];
  /** Top of the auth sheet (Sign in, Forgot password). */
  sheet: number;
  /** Top of the intro's bottom panel, with its lime edge. */
  panel: number;
  /** Coins float on their loops. */
  hover: boolean;
};

const DESIGN = { width: 402, height: 874 } as const;
const LOGO_CENTER = { x: 201, y: 271.78 }; // Welcome logo (82.95, 153.78) + 118
const WELCOME_LOGO = 236;
export const AUTH_LOGO = 92;

export function fit(frame: Frame) {
  return {
    k: Math.min(frame.width / DESIGN.width, frame.height / DESIGN.height),
    ky: frame.height / DESIGN.height,
  };
}

/** Top of the white sheet on Sign in and Forgot password (Figma: 111 under a 47 status bar). */
export function authSheetTop(frame: Frame): number {
  return frame.top + 64;
}

/** Centre of the logo on the auth sheet (15 pt below its top edge). */
export function authLogoCenter(frame: Frame): number {
  return authSheetTop(frame) + 15 + AUTH_LOGO / 2;
}

/** Logo centres on Let's build (178 pt at 163) and Building (154 pt at 138). */
const BUILD_LOGO = { size: 178, y: 252 };
const BUILDING_LOGO = { size: 154, y: 215 };

/** Top of the intro's bottom panel (Figma: 499). */
export function introPanelTop(frame: Frame): number {
  return Math.round(499 * fit(frame).ky);
}

function welcomeCoins(frame: Frame): ElementPose[] {
  const { k, ky } = fit(frame);
  return coins.map((coin) => ({
    x: frame.width / 2 + (coin.x - DESIGN.width / 2) * k,
    y: coin.y * ky,
    scale: k,
    rotate: coin.rotate,
    opacity: 1,
  }));
}

/** Coins thrown outward from the logo, off screen. */
function scatteredCoins(frame: Frame): ElementPose[] {
  const { k, ky } = fit(frame);
  const cx = frame.width / 2;
  const cy = LOGO_CENTER.y * ky;
  return welcomeCoins(frame).map((coin, i) => ({
    x: cx + (coin.x - cx) * 2.6,
    y: cy + (coin.y - cy) * 2.6 - 40,
    scale: k * 1.15,
    rotate: coin.rotate + (i % 2 === 0 ? 40 : -40),
    opacity: 0,
  }));
}

export function stagePose(name: PoseName, frame: Frame): StagePose {
  const { k, ky } = fit(frame);
  const hidden = frame.height + 24;
  switch (name) {
    case "splash":
      return {
        backdrop: { auth: 0, plain: 0, building: 0, splash: 1 },
        glow: 0,
        logo: {
          x: frame.width / 2,
          y: frame.height / 2,
          scale: SPLASH_LOGO / LOGO_BASE,
          rotate: 0,
          opacity: 1,
          shadow: 0,
          breathe: false,
        },
        // Hidden behind the logo, ready to burst out.
        coins: coins.map(() => ({
          x: frame.width / 2,
          y: frame.height / 2,
          scale: k * 0.6,
          rotate: 0,
          opacity: 0,
        })),
        sheet: hidden,
        panel: hidden,
        hover: false,
      };
    case "welcome":
      return {
        backdrop: { auth: 0, plain: 0, building: 0, splash: 0 },
        glow: 1,
        logo: {
          x: frame.width / 2 + (LOGO_CENTER.x - DESIGN.width / 2) * k,
          y: LOGO_CENTER.y * ky,
          scale: (WELCOME_LOGO * k) / LOGO_BASE,
          rotate: 0,
          opacity: 1,
          shadow: 1,
          breathe: false,
        },
        coins: welcomeCoins(frame),
        sheet: hidden,
        panel: hidden,
        hover: true,
      };
    case "intro":
      return {
        backdrop: { auth: 0, plain: 1, building: 0, splash: 0 },
        glow: 0,
        logo: {
          x: frame.width / 2,
          y: -LOGO_BASE,
          scale: 0.7,
          rotate: -8,
          opacity: 0,
          shadow: 0,
          breathe: false,
        },
        coins: scatteredCoins(frame),
        sheet: hidden,
        panel: introPanelTop(frame),
        hover: false,
      };
    case "auth":
      return {
        backdrop: { auth: 1, plain: 0, building: 0, splash: 0 },
        glow: 0,
        logo: {
          x: frame.width / 2,
          y: authLogoCenter(frame),
          scale: AUTH_LOGO / LOGO_BASE,
          rotate: 0,
          opacity: 1,
          shadow: 0,
          breathe: false,
        },
        coins: scatteredCoins(frame),
        sheet: authSheetTop(frame),
        panel: hidden,
        hover: false,
      };
    case "question":
      return {
        backdrop: { auth: 0, plain: 1, building: 0, splash: 0 },
        glow: 0,
        logo: {
          x: frame.width / 2,
          y: -LOGO_BASE,
          scale: 0.7,
          rotate: 8,
          opacity: 0,
          shadow: 0,
          breathe: false,
        },
        coins: scatteredCoins(frame),
        sheet: hidden,
        panel: hidden,
        hover: false,
      };
    case "build":
    case "building": {
      const spot = name === "build" ? BUILD_LOGO : BUILDING_LOGO;
      return {
        backdrop: {
          auth: 0,
          plain: 1,
          building: name === "building" ? 1 : 0,
          splash: 0,
        },
        glow: 0,
        logo: {
          x: frame.width / 2,
          y: spot.y * ky,
          scale: (spot.size * k) / LOGO_BASE,
          rotate: 0,
          opacity: 1,
          shadow: 1,
          breathe: name === "building",
        },
        coins: scatteredCoins(frame),
        sheet: hidden,
        panel: hidden,
        hover: false,
      };
    }
  }
}

/** Where the Let's build and Building content starts: under the logo. */
export function buildContentTop(name: "build" | "building", frame: Frame) {
  const { k, ky } = fit(frame);
  const spot = name === "build" ? BUILD_LOGO : BUILDING_LOGO;
  return spot.y * ky + (spot.size * k) / 2;
}

// ── Timing ────────────────────────────────────────────────────────────────────

/** Duration-based springs (Reanimated's dampingRatio form). */
export const springs = {
  /** Logo and coins moving between poses: the brand's bounce. */
  bounce: { duration: 650, dampingRatio: 0.62 },
  /** Content entering. */
  pop: { duration: 450, dampingRatio: 0.7 },
  /** The sheet and anything that must not overshoot. */
  settle: { duration: 400, dampingRatio: 1 },
} as const;

export type StageTiming = {
  backdropMs: number;
  logoDelay: number;
  coinDelay: (index: number) => number;
  sheetDelay: number;
};

/** How the stage moves from one pose to the next. */
export function stageTiming(from: PoseName, to: PoseName): StageTiming {
  if (from === "splash") {
    // Cold start: green fades as the logo bounces up; coins burst out.
    return {
      backdropMs: 600,
      logoDelay: 80,
      coinDelay: (i) => 220 + i * 40,
      sheetDelay: 0,
    };
  }
  if (to === "welcome") {
    // Coming back: the logo returns first, coins fall in after it.
    return {
      backdropMs: 400,
      logoDelay: 0,
      coinDelay: (i) => 120 + i * 30,
      sheetDelay: 0,
    };
  }
  // Leaving Welcome or moving between other poses: coins go at once.
  return {
    backdropMs: 400,
    logoDelay: 0,
    coinDelay: (i) => i * 15,
    sheetDelay: to === "auth" ? 60 : 0,
  };
}

/** Content: stagger between items, capped so long lists finish quickly. */
export const STAGGER_MS = 50;
export const MAX_STAGGERED = 8;
/** Content leaving. */
export const EXIT_MS = 160;
/** Content waits this long after the cold-start sequence begins. */
export const COLD_START_CONTENT_DELAY = 500;
/** Content waits for the old page to start leaving. */
export const PAGE_CONTENT_DELAY = 120;
