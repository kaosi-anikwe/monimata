// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Whether the user has been shown that Review's cards can be swiped, and has
 * done it. Kept on the phone, as what they know doesn't change with the
 * account.
 */
import { create } from "zustand";

import { deviceStorage } from "@/lib/storage/storage";

const SHOWN = "review.swipeShown";
const SWIPED = "review.swiped";

export const useSwipeHint = create<{ shown: boolean; swiped: boolean }>()(
  () => ({
    shown: deviceStorage().getBoolean(SHOWN) ?? false,
    swiped: deviceStorage().getBoolean(SWIPED) ?? false,
  }),
);

/** The top card has leaned each way, which it does once. */
export function swipeShown(): void {
  deviceStorage().set(SHOWN, true);
  useSwipeHint.setState({ shown: true });
}

/** The user swiped a card away, so they need no telling. */
export function swipeLearned(): void {
  if (useSwipeHint.getState().swiped) return;
  deviceStorage().set(SWIPED, true);
  useSwipeHint.setState({ swiped: true });
}
