import type { Streak } from "@monimata/shared-types";
import { useEffect, useState } from "react";

import { streakExplained, useExplained } from "../explained";
import { StreakMoment } from "./StreakMoment";
import { StreakSheet } from "./StreakSheet";

/**
 * What the day's first review sets off over Review: a moment at the top of
 * the screen, or, the first time ever, the sheet that explains Streaks. Once
 * Review is finished its own celebration takes the moment's place.
 */
export function StreakInReview({
  earned,
  finished,
}: {
  /** The Streak, once an answer here made today count. */
  earned: Streak | null;
  finished: boolean;
}) {
  const { explained } = useExplained();
  const [first] = useState(!explained);
  const [open, setOpen] = useState(false);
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
      finished ? 2200 : 0,
    );
    return () => clearTimeout(timer);
  }, [explain, finished]);

  if (!earned) return null;
  return (
    <>
      {!first && !over && !finished ? (
        <StreakMoment
          streak={earned}
          onPress={() => {
            setOver(true);
            setOpen(true);
          }}
          onOver={() => setOver(true)}
        />
      ) : null}
      <StreakSheet
        streak={earned}
        celebrates={first}
        isPresented={open}
        onDismiss={() => setOpen(false)}
      />
    </>
  );
}
