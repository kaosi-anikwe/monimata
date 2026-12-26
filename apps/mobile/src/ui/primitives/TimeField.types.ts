// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

export type TimeFieldProps = {
  /** A time of day, "HH:MM" on the 24-hour clock ("22:00"). */
  value: string;
  onChange: (value: string) => void;
  /** Read by screen readers ("Quiet hours start"). Show visible text beside it separately. */
  accessibilityLabel: string;
  disabled?: boolean;
  testID?: string;
};

/** "HH:MM" as today's date at that time, for the native pickers. */
export function timeToDate(value: string): Date {
  const [hours = 0, minutes = 0] = value.split(":").map(Number);
  const date = new Date();
  date.setHours(hours, minutes, 0, 0);
  return date;
}

export function dateToTime(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** "22:00" in the phone's own style ("10:00 PM", or "22:00"). */
export function formatTime(value: string): string {
  return timeToDate(value).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}
