// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Build-time settings. Metro inlines `EXPO_PUBLIC_*` values from
 * apps/mobile/.env (see .env.example), so each is read with its full name.
 */
import Constants from "expo-constants";
import { Platform } from "react-native";

function withoutTrailingSlash(url: string | undefined): string | undefined {
  const trimmed = url?.trim().replace(/\/+$/, "");
  return trimmed ? trimmed : undefined;
}

/** The MoniMata API. */
export const apiUrl = withoutTrailingSlash(process.env.EXPO_PUBLIC_API_URL);

/** The auth hub (console gateway): sign-in, tokens and the user's profile. */
export const authUrl =
  withoutTrailingSlash(process.env.EXPO_PUBLIC_CONSOLE_URL) ?? apiUrl;

/** Sent as `X-App-Version`; the API rejects versions below its minimum. */
export const appVersion = Constants.expoConfig?.version ?? "0.0.0";

/** Sent as `X-App-Platform`; the auth hub returns tokens in the body when present. */
export const appPlatform = Platform.OS;

/**
 * Google OAuth clients (Google Cloud project "monimata"). Client IDs aren't
 * secrets: the web client is the audience of the ID token the auth hub
 * checks, and iOS signs in through its own client. Android clients have no
 * ID to configure: Google matches the package name and signing certificate.
 * `EXPO_PUBLIC_GOOGLE_*` overrides them for another project.
 */
export const googleClientIds = {
  web:
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ??
    "996924486177-im4ubdit3g8uhelc0ucr011rirt7aeo4.apps.googleusercontent.com",
  ios:
    process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ??
    "996924486177-4b1g4hbbu8vuh3qp5ffjokvvfq5dfa2o.apps.googleusercontent.com",
};

/**
 * RevenueCat's public SDK key. Development builds use the Test Store key
 * (purchases without either store); RevenueCat refuses it in release builds,
 * which use each platform's own key. A development build without it uses the
 * platform's too, to buy from the real store as one of its testers. Undefined: purchases are unavailable.
 */
export const revenueCatApiKey: string | undefined =
  // `||`: a key left empty in .env is no key.
  (__DEV__ ? process.env.EXPO_PUBLIC_REVENUECAT_TEST_KEY : undefined) ||
  (Platform.OS === "ios"
    ? process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY
    : process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY) ||
  undefined;

/** Where crash reports go. Not a secret. Without it, none are sent. */
export const sentryDsn = process.env.EXPO_PUBLIC_SENTRY_DSN || undefined;

/** The RevenueCat entitlement that unlocks MoniMata. */
export const ENTITLEMENT = "monimata_subscription";

/** The website, which has Help's articles too. Its links to them open the app. */
export const siteUrl = "https://monimata.ng";

/** The legal pages sign-up agrees to (the same as the v1 app's). */
export const legalUrls = {
  terms: `${siteUrl}/terms-of-service`,
  privacy: `${siteUrl}/privacy-policy`,
} as const;

/** Where users write to the team. */
export const supportEmail = "support@monimata.ng";

/** The code, which anyone may read. */
export const sourceUrl = "https://github.com/kaosi-anikwe/monimata";
export const licenceUrl = "https://www.gnu.org/licenses/agpl-3.0.html";

export class ConfigError extends Error {
  name = "ConfigError";
}

/** The URL, or a clear error naming the missing `.env` setting. */
export function requireUrl(url: string | undefined, setting: string): string {
  if (!url) {
    throw new ConfigError(
      `${setting} is not set. Copy apps/mobile/.env.example to apps/mobile/.env.`,
    );
  }
  return url;
}
