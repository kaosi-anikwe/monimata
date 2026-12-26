// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

export type FabProps = {
  /** What it adds, for screen readers ("Add transaction"). */
  accessibilityLabel: string;
  onPress: () => void;
  testID?: string;
};

/** Material's standard size, and how far it sits from the screen's edges. */
export const FAB_SIZE = 56;
export const FAB_MARGIN = 16;
/** Room a scrolling screen leaves at its end, so its last row clears the button. */
export const FAB_CLEARANCE = FAB_SIZE + FAB_MARGIN * 2;
