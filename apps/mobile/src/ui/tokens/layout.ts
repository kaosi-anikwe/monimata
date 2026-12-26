// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Spacing, radius, sizes, shadows and motion. Values come from the most
 * frequent design values snapped to a 4-point grid (2, 6 and 10 are kept
 * because the design uses them for tight chips and pills).
 */

/** Spacing scale, named by multiples of 4 (space[4] = 16). */
export const space = {
  0: 0,
  0.5: 2,
  1: 4,
  1.5: 6,
  2: 8,
  2.5: 10,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
} as const;

/** Screen edge padding and card inset. */
export const layout = {
  screenPadding: space[4],
  cardPadding: space[4],
  rowGap: space[3],
  sectionGap: space[6],
} as const;

export const radius = {
  xs: 4, // between the rows of a long list
  sm: 8, // icon tiles, chart segments
  md: 12, // stat tiles, inputs, category rows
  lg: 16, // cards, list groups, menus, tab bar
  xl: 24, // bottom sheets (top corners)
  full: 9999, // pills, chips, buttons, progress bars, avatars
} as const;

export const sizes = {
  /** `provider`: the "Continue with Google / Apple" pills. */
  button: { lg: 48, provider: 44, md: 40, sm: 36, xs: 32 },
  iconButton: 36,
  /** Material's icon button in a top app bar, 48 to the touch. */
  barButton: 40,
  field: 60,
  searchField: 44,
  row: 60,
  optionRow: 56,
  chip: 30,
  /** Onboarding's choice chips (Figma "Fun Chip"). */
  chipLarge: 36,
  badge: 22,
  segmented: 36,
  tabBar: 66,
  icon: { xs: 14, sm: 16, md: 20, lg: 24, xl: 30 },
  iconTile: 36,
  avatar: { xs: 24, sm: 36, md: 40, xl: 88 },
  progress: { thin: 6, md: 14, lg: 24 },
  ring: { size: 36, stroke: 3 },
  /** Smallest comfortable touch target; smaller controls extend to it with hitSlop. */
  touchTarget: 44,
  grabber: { width: 44, height: 6 },
  switch: { width: 40, height: 20 },
} as const;

/** `boxShadow` strings (React Native's CSS-style shadows). */
export const shadows = {
  menu: "0px 2px 4px rgba(0, 0, 0, 0.08)",
  button: "0px 6px 12px rgba(16, 16, 17, 0.2)",
  raised: "0px 6px 14px rgba(0, 0, 0, 0.35)",
  glow: "0px 0px 18px rgba(168, 224, 99, 0.55)",
} as const;

/**
 * Durations (ms) and cubic-bezier curves. `out` is for feedback and anything
 * appearing or changing value; `inOut` is for things moving across the
 * screen. There is no ease-in: it starts slow at the moment the user is
 * watching. `src/ui/internal/motion.ts` turns the curves into Reanimated
 * easings.
 */
export const motion = {
  duration: {
    press: 120,
    fast: 150,
    base: 250,
    slow: 400,
    /** A figure rolling to its new value after money moves. */
    roll: 600,
  },
  easing: {
    out: [0.23, 1, 0.32, 1],
    inOut: [0.77, 0, 0.175, 1],
    /** Overshoots a little, then settles: a confirmation popping in. */
    overshoot: [0.34, 1.56, 0.64, 1],
  },
} as const;
