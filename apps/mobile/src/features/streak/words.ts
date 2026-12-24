/** What the app says about a Streak. */
import type { Streak, StreakWeekDay } from "@monimata/shared-types";

/** What follows the number: "12" "day streak", or "30" "days in a row". */
export const afterNumber = (streak: Streak): string =>
  streak.milestone === streak.days ? "days in a row" : "day streak";

/** The day it starts there's no number to be proud of yet. */
export const startsToday = (streak: Streak): boolean =>
  streak.days === 1 && streak.reviewed_today;

/** The Streak in words, for a title or a screen reader. */
export function inWords(streak: Streak): string {
  if (streak.days === 0) return "No streak yet";
  if (startsToday(streak)) return "Your streak starts today";
  return streak.milestone === streak.days
    ? `${streak.days} days in a row`
    : `${streak.days}-day streak`;
}

const MILESTONES: Record<number, string> = {
  7: "A whole week of knowing where your money goes.",
  30: "A month of knowing where your money goes.",
  100: "A hundred days of knowing where your money goes.",
  365: "A whole year of knowing where your money goes.",
};

/** What the finish says about the milestone it celebrates, if there is one. */
export const milestoneLine = (streak: Streak): string | null =>
  (streak.milestone && MILESTONES[streak.milestone]) || null;

const DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

export const dayName = (index: number): string => DAYS[index] ?? "";

const DID: Record<NonNullable<StreakWeekDay["kind"]>, string> = {
  reviewed: "reviewed",
  quiet: "nothing to review",
  free: "free day",
  missed: "missed",
};

/** This week for a screen reader, up to today. */
export function weekInWords(streak: Streak): string {
  const days = streak.week.flatMap(({ day, kind }, i) => {
    if (kind) return [`${dayName(i)}, ${DID[kind]}`];
    return day === streak.today ? ["Today, not counted yet"] : [];
  });
  return days.length > 0
    ? `This week: ${days.join(". ")}.`
    : "Nothing this week yet";
}

/** The day this week's free one went to, or null while it's left. */
export function freeDay(streak: Streak): string | null {
  const index = streak.week.findIndex(({ kind }) => kind === "free");
  return index < 0 ? null : dayName(index);
}
