// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useCallback, useEffect, useRef } from "react";
import { AccessibilityInfo, Platform } from "react-native";

/** A press has changed the state by then, or it isn't going to. */
const ANSWERS_WITHIN = 1000;

/**
 * Says "Checked" or "Not checked" when a press changes a tick box or a radio
 * button. TalkBack says nothing by itself, so the user can't tell it worked.
 * VoiceOver does. Returns what to call on each press.
 */
export function useSaysChecked(
  checked: boolean | "mixed" | undefined,
): () => void {
  const pressedAt = useRef(0);
  useEffect(() => {
    if (Platform.OS !== "android" || checked === undefined) return;
    if (Date.now() - pressedAt.current > ANSWERS_WITHIN) return;
    pressedAt.current = 0;
    AccessibilityInfo.announceForAccessibility(
      checked ? "Checked" : "Not checked",
    );
  }, [checked]);
  return useCallback(() => {
    pressedAt.current = Date.now();
  }, []);
}
