// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Streak } from "@monimata/shared-types";
import { useEffect } from "react";

import { earnedIsShowing, forgetEarned, useEarned } from "../earned";
import { StreakCelebration } from "./StreakCelebration";

/** Lets the form that was saved slide away before the sheet rises. */
const SETTLES_MS = 1200;

/**
 * Celebrates the Streak a saved transaction moved on. Render it only on the
 * screen in front: once that's left, it's over.
 */
export function StreakEarned({ above }: { above: number }) {
  const streak = useEarned((state) => state.streak);
  return streak ? (
    <Celebrating key={streak.today} streak={streak} above={above} />
  ) : null;
}

function Celebrating({ streak, above }: { streak: Streak; above: number }) {
  useEffect(() => {
    earnedIsShowing();
    return forgetEarned;
  }, []);
  return (
    <StreakCelebration
      earned={streak}
      above={above}
      explainsAfter={SETTLES_MS}
    />
  );
}
