// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The native splash (app.json `expo-splash-screen`: the logo on brand green).
 * It stays up from launch until the first screen has drawn a frame that
 * looks the same, then hides with no fade, so the swap is invisible.
 */
import * as SplashScreen from "expo-splash-screen";

let showing = true;

/** Call once at start-up, before anything renders. */
export function holdSplash(): void {
  SplashScreen.setOptions({ fade: false, duration: 0 });
  void SplashScreen.preventAutoHideAsync().catch(() => {});
}

/** True until `hideSplash` runs: the app is in its cold start. */
export function splashIsShowing(): boolean {
  return showing;
}

/** Hides the native splash. Later calls do nothing. */
export function hideSplash(): void {
  if (!showing) return;
  showing = false;
  SplashScreen.hide();
}
