// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Theme } from "../theme/ThemeProvider";
import { textStyles } from "../tokens";

/** The native stack header of a screen pushed over the Plan. */
export function stackHeader(colors: Theme["colors"], title: string) {
  return {
    headerShown: true,
    title,
    headerShadowVisible: false,
    headerStyle: { backgroundColor: colors.background.screen },
    headerTintColor: colors.text.primary,
    headerTitleStyle: {
      fontFamily: textStyles.titleLarge.fontFamily,
      fontSize: textStyles.titleLarge.fontSize,
    },
    headerBackButtonDisplayMode: "minimal" as const,
  };
}
