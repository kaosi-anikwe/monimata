// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Streak } from "@monimata/shared-types";
import { useEffect, useState } from "react";

import { streakExplained, useExplained } from "../explained";
import { StreakMoment } from "./StreakMoment";
import { StreakSheet } from "./StreakSheet";

/**
 * What it sets off when today counts: a moment near the bottom, or, the first
 * time ever, the sheet that explains Streaks. Once Review is finished its own
 * celebration takes the moment's place.
 */
export function StreakCelebration({
  earned,
  finished = false,
  above,
  explainsAfter = 0,
}: {
  /** The Streak, once something made today count. */
  earned: Streak | null;
  finished?: boolean;
  /** How far up the moment sits: over the buttons at the bottom. */
  above: number;
  /** Ms before the sheet opens by itself, for the screen to settle. */
  explainsAfter?: number;
}) {
  const { explained } = useExplained();
  const [first] = useState(!explained);
  // Null until it's first opened, so the moment has no sheet to wait for.
  const [open, setOpen] = useState<boolean | null>(null);
  const [over, setOver] = useState(false);

  const explain = earned !== null && !explained;
  useEffect(() => {
    if (!explain) return;
    // The finish plays out before anything covers it.
    const timer = setTimeout(
      () => {
        setOpen(true);
        streakExplained();
      },
      finished ? 2200 : explainsAfter,
    );
    return () => clearTimeout(timer);
  }, [explain, finished, explainsAfter]);

  if (!earned) return null;
  return (
    <>
      {!first && !over && !finished ? (
        <StreakMoment
          streak={earned}
          above={above}
          onPress={() => {
            setOver(true);
            setOpen(true);
          }}
          onOver={() => setOver(true)}
        />
      ) : null}
      {open !== null ? (
        <StreakSheet
          streak={earned}
          celebrates={first}
          isPresented={open}
          onDismiss={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}
