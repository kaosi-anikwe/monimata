// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useEffect, useRef } from "react";
import { AccessibilityInfo, type HostInstance } from "react-native";

/** After what it replaced has gone, or the screen reader goes looking again. */
const SETTLE = 350;

/**
 * Takes a screen reader to something new and so reads it out, where the
 * screen changes under it: the next question, the next card. Left alone it
 * stays on the button that was pressed, or lands on whatever is nearest, and
 * the user acts on something they haven't heard.
 *
 * Put the ref on what to read first. It's read whenever `what` changes, and
 * on arrival too with `onArrival`. Does nothing without a screen reader.
 */
export function useReadOut(
  what: string | number | null,
  { onArrival = false } = {},
) {
  const ref = useRef<HostInstance>(null);
  const read = useRef(onArrival ? null : what);
  useEffect(() => {
    if (read.current === what) return;
    let gone = false;
    const timer = setTimeout(() => {
      read.current = what;
      void AccessibilityInfo.isScreenReaderEnabled().then((reading) => {
        if (!reading || gone || !ref.current) return;
        AccessibilityInfo.sendAccessibilityEvent(ref.current, "focus");
      });
    }, SETTLE);
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [what]);
  return ref;
}
