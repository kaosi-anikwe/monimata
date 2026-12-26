// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

export type DateFieldProps = {
  label: string;
  /** A calendar date, "YYYY-MM-DD", or null when none is picked. */
  value: string | null;
  onChange: (value: string | null) => void;
  /** Shown while there's no date ("Pick a date"). */
  placeholder?: string;
  /** The first date that can be picked. */
  minimumDate?: Date;
  /** The last date that can be picked. */
  maximumDate?: Date;
  /** Can be left without a date: shows "Clear date" once one is picked. */
  optional?: boolean;
  error?: string;
  /** "20 Mar 2026", for a field that shares its row. */
  short?: boolean;
  testID?: string;
};

/** "YYYY-MM-DD" as that day at midnight, on the phone's clock. */
export function parseDay(value: string): Date {
  const [year = 1970, month = 1, day = 1] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function formatDay(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** "2026-03-20" as "20 March 2026". */
export function showDay(value: string): string {
  return inWords(value, "long");
}

/** "2026-03-20" as "20 Mar 2026". */
export function showDayShort(value: string): string {
  return inWords(value, "short");
}

function inWords(value: string, month: "long" | "short"): string {
  return parseDay(value).toLocaleDateString("en-GB", {
    day: "numeric",
    month,
    year: "numeric",
  });
}
