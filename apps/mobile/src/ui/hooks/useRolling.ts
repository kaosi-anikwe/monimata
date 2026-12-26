// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useEffect, useState } from "react";
import { useReducedMotion } from "react-native-reanimated";

import { motion } from "../tokens";

type Roll = { from: number; to: number; scope: string; t: number };

/** Ease-out cubic: fast at first, settling on the new figure. */
const ease = (t: number) => 1 - (1 - t) ** 3;

const at = (roll: Roll) => roll.from + (roll.to - roll.from) * ease(roll.t);

/**
 * A number that rolls to its new value instead of jumping, as an Available
 * does after money moves. It rolls only while `scope` stays the same (a new
 * month shows its figures at once) and never with reduce motion on.
 * `from` is where the roll started, for colouring what it passes through.
 */
export function useRolling(
  value: number,
  scope: string,
  duration: number = motion.duration.roll,
): { value: number; from: number; rolling: boolean } {
  const reduceMotion = useReducedMotion();
  const [roll, setRoll] = useState<Roll>({
    from: value,
    to: value,
    scope,
    t: 1,
  });

  // Adjust the roll while rendering, when the value changes, so no frame
  // shows the new figure before it starts.
  let current = roll;
  if (value !== roll.to || scope !== roll.scope) {
    const animate = scope === roll.scope && !reduceMotion;
    current = {
      from: animate ? at(roll) : value,
      to: value,
      scope,
      t: animate ? 0 : 1,
    };
    setRoll(current);
  }

  const rolling = current.t < 1;
  useEffect(() => {
    if (!rolling) return;
    let frame = 0;
    let start: number | undefined;
    const step = (now: number) => {
      start ??= now;
      const t = Math.min(1, (now - start) / duration);
      setRoll((r) => ({ ...r, t }));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [current.from, current.to, rolling, duration]);

  return { value: at(current), from: current.from, rolling };
}
