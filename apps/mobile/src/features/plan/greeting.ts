// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * "Good morning" before noon, "Good afternoon" until five, then "Good
 * evening", by the phone's own clock: a greeting is about where the person
 * is. (Plan months follow Lagos, as the API does.)
 */
export function greeting(at: Date = new Date()): string {
  const hour = at.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}
