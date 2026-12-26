// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The target form and a target's words. The form's Repeat is the
 * API's frequency, with "date" for `custom`; Needed by is one date whatever
 * the repeat, from which a weekly target takes its weekday and a monthly
 * one its day of the month. A target by a date counts what earlier months
 * saved, which the API calls `refill`.
 */
import type {
  CategoryTarget,
  CategoryTargetUpsert,
  TargetBehavior,
} from "@monimata/shared-types";

export type Repeat = "weekly" | "monthly" | "yearly" | "date";

export type TargetDraft = {
  amount: number | null;
  repeat: Repeat;
  /** "YYYY-MM-DD", or null when not picked. */
  neededBy: string | null;
  reason: string;
  /** Weekly, monthly and yearly targets: refill or set aside. */
  behavior: Exclude<TargetBehavior, "balance">;
};

const pad = (n: number) => String(n).padStart(2, "0");
const day = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** The form for a category's target, or a fresh one. */
export function draftOf(
  target: CategoryTarget | null | undefined,
  today: Date = new Date(),
): TargetDraft {
  if (!target) {
    return {
      amount: null,
      repeat: "monthly",
      neededBy: null,
      reason: "",
      behavior: "set_aside",
    };
  }
  const repeat: Repeat =
    target.frequency === "custom" ? "date" : target.frequency;
  return {
    amount: target.target_amount,
    repeat,
    neededBy: neededByOf(target, today),
    reason: target.reason ?? "",
    behavior: target.behavior === "refill" ? "refill" : "set_aside",
  };
}

/** Its Needed by: the date itself, or the next day it falls due. */
function neededByOf(target: CategoryTarget, today: Date): string | null {
  if (target.target_date) return target.target_date;
  if (target.frequency === "weekly" && target.day_of_week != null) {
    // API weekdays start on Monday (0); JavaScript's on Sunday (0).
    const ahead = (target.day_of_week - ((today.getDay() + 6) % 7) + 7) % 7;
    const next = new Date(today);
    next.setDate(today.getDate() + ahead);
    return day(next);
  }
  if (target.frequency === "monthly" && target.day_of_month != null) {
    const last = new Date(
      today.getFullYear(),
      today.getMonth() + 1,
      0,
    ).getDate();
    const d =
      target.day_of_month === 0 ? last : Math.min(target.day_of_month, last);
    return day(new Date(today.getFullYear(), today.getMonth(), d));
  }
  return null;
}

/** Whether Repeat needs a Needed by date to save. */
export function needsDate(repeat: Repeat): boolean {
  return repeat === "yearly" || repeat === "date";
}

/** The API's target, or null while the form can't be saved. */
export function upsertOf(draft: TargetDraft): CategoryTargetUpsert | null {
  if (draft.amount === null || draft.amount <= 0) return null;
  if (needsDate(draft.repeat) && !draft.neededBy) return null;
  const reason = draft.reason.trim() || null;
  const date = draft.neededBy ? parseDay(draft.neededBy) : null;
  switch (draft.repeat) {
    case "weekly":
      return {
        frequency: "weekly",
        behavior: draft.behavior,
        target_amount: draft.amount,
        day_of_week: date ? (date.getDay() + 6) % 7 : null,
        reason,
      };
    case "monthly":
      return {
        frequency: "monthly",
        behavior: draft.behavior,
        target_amount: draft.amount,
        day_of_month: date ? date.getDate() : null,
        reason,
      };
    case "yearly":
      return {
        frequency: "yearly",
        behavior: draft.behavior,
        target_amount: draft.amount,
        target_date: draft.neededBy,
        reason,
      };
    case "date":
      return {
        frequency: "custom",
        behavior: "refill",
        target_amount: draft.amount,
        target_date: draft.neededBy,
        reason,
      };
  }
}

function parseDay(value: string): Date {
  const [y = 1970, m = 1, d = 1] = value.split("-").map(Number);
  return new Date(y, m - 1, d);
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
