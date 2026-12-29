// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { createContext, use, useMemo, type ReactNode } from "react";
import { PixelRatio, useColorScheme, useWindowDimensions } from "react-native";

import {
  colorSchemes,
  textStylesAt,
  type ColorSchemeName,
  type ColorTokens,
  type TextStyles,
} from "../tokens";

export type Theme = {
  scheme: ColorSchemeName;
  colors: ColorTokens;
  /** The type scale, fitted to the system text size. */
  textStyles: TextStyles;
};

const ThemeContext = createContext<Theme | null>(null);

/**
 * Provides the colour scheme to the tree. `scheme` overrides the system
 * setting (the "Display options" preference); leave it undefined to follow
 * the system.
 */
export function ThemeProvider({
  scheme,
  children,
}: {
  scheme?: ColorSchemeName;
  children: ReactNode;
}) {
  const system = useColorScheme();
  const resolved: ColorSchemeName =
    scheme ?? (system === "dark" ? "dark" : "light");
  const textStyles = textStylesAt(useWindowDimensions().fontScale);
  const value = useMemo(
    () => ({ scheme: resolved, colors: colorSchemes[resolved], textStyles }),
    [resolved, textStyles],
  );
  return <ThemeContext value={value}>{children}</ThemeContext>;
}

/** The active scheme, its colour tokens and the text styles. Falls back to the system's settings outside a provider. */
export function useTheme(): Theme {
  const theme = use(ThemeContext);
  const system = useColorScheme();
  if (theme) return theme;
  const scheme: ColorSchemeName = system === "dark" ? "dark" : "light";
  return {
    scheme,
    colors: colorSchemes[scheme],
    textStyles: textStylesAt(PixelRatio.getFontScale()),
  };
}
