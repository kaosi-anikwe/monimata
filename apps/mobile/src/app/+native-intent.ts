/**
 * Links the system opens the app with, before Expo Router routes them.
 *
 * Apple's web sign-in (Android) ends by opening `monimata-mobile://auth/apple`;
 * the browser session that started it reads that URL, so the router must not
 * treat it as a screen.
 */
export function redirectSystemPath({ path }: { path: string }): string | null {
  try {
    if (path.includes("auth/apple")) return null;
  } catch {
    // Never let a malformed link crash the app.
  }
  return path;
}
