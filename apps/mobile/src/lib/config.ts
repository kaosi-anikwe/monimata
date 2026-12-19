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
