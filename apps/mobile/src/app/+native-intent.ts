// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Links the system opens the app with, before Expo Router routes them.
 *
 * - Apple's web sign-in (Android) ends by opening
 *   `monimata-mobile://auth/apple`; the browser session that started it reads
 *   that URL, so the router must not treat it as a screen.
 * - The website's links to its articles, and invites to a plan, open in the app.
 */
import { routeOf } from "@/features/help/links";
import { inviteRouteOf } from "@/features/together/links";

export function redirectSystemPath({ path }: { path: string }): string | null {
  try {
    if (path.includes("auth/apple")) return null;
    return routeOf(path) ?? inviteRouteOf(path) ?? path;
  } catch {
    // Never let a malformed link crash the app.
    return path;
  }
}
