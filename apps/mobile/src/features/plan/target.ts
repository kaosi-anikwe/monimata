// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The target form and a target's words. The form's Repeat is the
 * API's frequency, with "date" for `custom`. Needed by is a day of the week
 * for a weekly target, a day of the month for a monthly one, and a date for
 * the others. A target by a date counts what earlier months saved, which the
 * API calls `refill`.
 */
import type {
  BudgetCategory,
  CategoryTarget,
  CategoryTargetUpsert,
  TargetBehavior,
} from "@monimata/shared-types";

import type { Month } from "./month";

export type Repeat = "weekly" | "monthly" | "yearly" | "date";

export type TargetDraft = {
  amount: number | null;
  repeat: Repeat;
  /** Weekly targets: 0 is Monday, 6 is Sunday, as in the API. */
  weekday: number;
  /** Monthly targets: 1 to 31, or `LAST_DAY`. */
  monthDay: number;
  /** Yearly targets and ones by a date: "YYYY-MM-DD", or null when not picked. */
  date: string | null;
  reason: string;
  /** Weekly, monthly and yearly targets: refill or set aside. */
  behavior: Exclude<TargetBehavior, "balance">;
};

const SUNDAY = 6;
/** The month's last day, however long it is. */
export const LAST_DAY = 0;

export const WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
].map((label, day) => ({ value: String(day), label }));

export const MONTH_DAYS = [
  ...Array.from({ length: 31 }, (_, i) => ({
    value: String(i + 1),
    label: ordinal(i + 1),
    short: String(i + 1),
  })),
  { value: String(LAST_DAY), label: "Last day" },
];

/** Whether some months end before this day, so it falls on their last. */
export const missingSomeMonths = (monthDay: number) => monthDay > 28;

/** 21 as "21st". */
function ordinal(n: number): string {
  const teen = n > 10 && n < 14;
  const ending = teen ? undefined : { 1: "st", 2: "nd", 3: "rd" }[n % 10];
  return `${n}${ending ?? "th"}`;
}

/** The form for a category's target, or a fresh one. */
export function draftOf(
  target: CategoryTarget | null | undefined,
): TargetDraft {
  return {
    amount: target?.target_amount ?? null,
    repeat:
      target?.frequency === "custom"
        ? "date"
        : (target?.frequency ?? "monthly"),
    weekday: target?.day_of_week ?? SUNDAY,
    monthDay: target?.day_of_month ?? LAST_DAY,
    date: target?.target_date ?? null,
    reason: target?.reason ?? "",
    behavior: target?.behavior === "refill" ? "refill" : "set_aside",
  };
}

/** Whether Needed by is a date, which has to be picked before saving. */
export function needsDate(repeat: Repeat): boolean {
  return repeat === "yearly" || repeat === "date";
}

/** The API's target, or null while the form can't be saved. */
export function upsertOf(draft: TargetDraft): CategoryTargetUpsert | null {
  if (draft.amount === null || draft.amount <= 0) return null;
  if (needsDate(draft.repeat) && !draft.date) return null;
  const reason = draft.reason.trim() || null;
  switch (draft.repeat) {
    case "weekly":
      return {
        frequency: "weekly",
        behavior: draft.behavior,
        target_amount: draft.amount,
        day_of_week: draft.weekday,
        reason,
      };
    case "monthly":
      return {
        frequency: "monthly",
        behavior: draft.behavior,
        target_amount: draft.amount,
        day_of_month: draft.monthDay,
        reason,
      };
    case "yearly":
      return {
        frequency: "yearly",
        behavior: draft.behavior,
        target_amount: draft.amount,
        target_date: draft.date,
        reason,
      };
    case "date":
      return {
        frequency: "custom",
        behavior: "refill",
        target_amount: draft.amount,
        target_date: draft.date,
        reason,
      };
  }
}

function parseDay(value: string): Date {
  const [y = 1970, m = 1, d = 1] = value.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/**
 * Whether a target by a date is over in this month, which it is once its own
 * has passed: the API asks for nothing until it gets a new date.
 */
export function hasEnded(
  target: Pick<BudgetCategory, "target_frequency" | "target_date">,
  month: Month,
): boolean {
  return (
    target.target_frequency === "custom" &&
    target.target_date != null &&
    target.target_date.slice(0, 7) < month
  );
}

/**
 * When a target falls due, after its amount on the target card: "every
 * month", "by 20 March 2027". The amount itself is drawn by `<Amount>`, so
 * it follows hide-amounts.
 */
export function targetCadence(
  target: Pick<CategoryTarget, "frequency" | "target_date">,
): string {
  switch (target.frequency) {
    case "weekly":
      return "every week";
    case "monthly":
      return "every month";
    case "yearly":
      return "every year";
    case "custom":
      return target.target_date
        ? `by ${parseDay(target.target_date).toLocaleDateString("en-GB", {
            day: "numeric",
            month: "long",
            year: "numeric",
          })}`
        : "";
  }
}
