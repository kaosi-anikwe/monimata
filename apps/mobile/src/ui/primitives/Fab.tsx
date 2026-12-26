// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { FabProps } from "./Fab.types";

export type { FabProps } from "./Fab.types";

/**
 * The button for a tab's main action, floating over its bottom corner.
 * Android (`Fab.android.tsx`): Material's. iOS has no such control: there
 * the action is a tab of its own, detached from the others, which the tabs'
 * layout adds, so this draws nothing.
 */
export function Fab(_props: FabProps) {
  return null;
}
