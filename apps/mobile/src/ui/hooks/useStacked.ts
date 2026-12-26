// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useWindowDimensions } from "react-native";

/** The text size from which side-by-side content stacks. */
const STACK_AT_FONT_SCALE = 1.5;

/**
 * Whether content that sits side by side (a title and an amount, a row of
 * tiles) should stack instead, so at large text sizes nothing breaks
 * mid-word in a narrow column.
 */
export function useStacked(): boolean {
  return useWindowDimensions().fontScale >= STACK_AT_FONT_SCALE;
}
