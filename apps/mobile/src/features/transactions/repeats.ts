// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/** How a transaction repeats, in words, and when the next one is due. */
import type { RepeatFrequency, RepeatPayload } from "@monimata/shared-types";

import { dayOf } from "./describe";

export const FREQUENCIES = [
  { value: "daily", label: "Every day" },
  { value: "weekly", label: "Every week" },
  { value: "biweekly", label: "Every 2 weeks" },
  { value: "monthly", label: "Every month" },
  { value: "yearly", label: "Every year" },
] as const satisfies readonly { value: RepeatFrequency; label: string }[];

const DAYS = { daily: 1, weekly: 7, biweekly: 14 } as const;
const MONTHS = { monthly: 1, yearly: 12 } as const;

/** "2027-01-23" as "23 January", with its year once it's another year's. */
export function shortDay(day: string, now = new Date()): string {
  const date = partsOf(day);
  return new Date(date.year, date.month, date.day).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    ...(date.year === now.getFullYear() ? {} : { year: "numeric" }),
  });
}

export function repeatLabel(repeat: RepeatPayload | null | undefined): string {
  if (!repeat) return "Never";
  const every =
    FREQUENCIES.find((f) => f.value === repeat.frequency)?.label ?? "";
  return repeat.ends_on ? `${every} until ${shortDay(repeat.ends_on)}` : every;
}

function partsOf(day: string): { year: number; month: number; day: number } {
  const [year = 1970, month = 1, date = 1] = day.split("-").map(Number);
  return { year, month: month - 1, day: date };
}

/**
 * When the next one after `day` is due, as the API counts it: from today on,
 * and on the last day of a month too short for it.
 */
export function nextDue(
  frequency: RepeatFrequency,
  day: string,
  today: string = dayOf(new Date()),
): string {
  const start = partsOf(day);
  for (let count = 1; ; count += 1) {
    const due =
      frequency === "monthly" || frequency === "yearly"
        ? monthsOn(start, count * MONTHS[frequency])
        : new Date(
            start.year,
            start.month,
            start.day + count * DAYS[frequency],
          );
    const found = dayOf(due);
    if (found >= today) return found;
  }
}

function monthsOn(start: ReturnType<typeof partsOf>, months: number): Date {
  const last = new Date(start.year, start.month + months + 1, 0).getDate();
  return new Date(start.year, start.month + months, Math.min(start.day, last));
}
