// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/** The app's own colours, for widgets. Bundled with their layouts, where only
 * relative imports work. */
import { colorSchemes, type ColorTokens } from "../../ui/tokens/colors";
import type { WidgetColors } from "./types";

const of = (colors: ColorTokens): WidgetColors => ({
  background: colors.background.card,
  primary: colors.text.primary,
  secondary: colors.text.secondary,
  danger: colors.text.danger,
  warning: colors.text.warning,
  warningBar: colors.status.warningFill,
  track: colors.background.track,
  lime: colors.accent.lime,
  onLime: colors.text.onAccent,
  flame: colors.accent.brandBright,
  unlit: colors.streak.unlit,
});

/** How solid a widget's background is. Any lower and its text couldn't be read
 * over every wallpaper. */
export const OPACITIES = ["100", "90", "80", "70"] as const;
export type Opacity = (typeof OPACITIES)[number];

/** The same colours on a see-through background ("#FFFFFFCC"). Its text is all
 * in the main colour: over some wallpapers the others are too faint. */
export function seeThrough(
  colors: WidgetColors,
  opacity: Opacity,
): WidgetColors {
  if (opacity === "100") return colors;
  const alpha = Math.round((Number(opacity) / 100) * 255);
  const { primary } = colors;
  return {
    ...colors,
    background: `${colors.background}${alpha.toString(16).toUpperCase()}`,
    secondary: primary,
    danger: primary,
    warning: primary,
  };
}

export const widgetColors = {
  light: of(colorSchemes.light),
  dark: of(colorSchemes.dark),
};
