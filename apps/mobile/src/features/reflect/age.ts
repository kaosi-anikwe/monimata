// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/** Age of money, in words. */

/** "1 day", "28 days". */
export function days(count: number): string {
  return count === 1 ? "1 day" : `${count} days`;
}

/** "Up 5 days", "Down 1 day". */
export function ageChange(change: number): string {
  return `${change > 0 ? "Up" : "Down"} ${days(Math.abs(change))}`;
}

/** "after 3 more payments", before there's an age. */
export function paymentsLeft(count: number): string {
  return `after ${count} more ${count === 1 ? "payment" : "payments"}`;
}
