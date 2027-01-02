// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Google and Apple sign-in on the phone: get the provider's signed token for
 * the auth hub, which checks it (`signInWithGoogle` / `signInWithApple` in
 * ./session). The provider's own session isn't kept: MoniMata's session is
 * the hub's.
 *
 * Each returns `null` when the user cancels.
 */
import {
  GoogleSignin,
  isErrorWithCode,
  isSuccessResponse,
  statusCodes,
} from "@react-native-google-signin/google-signin";
import * as AppleAuthentication from "expo-apple-authentication";
import * as Crypto from "expo-crypto";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { Platform } from "react-native";

import { authUrl, googleClientIds, requireUrl } from "../config";
import type { AppleSignInRequest, GoogleSignInRequest } from "./types";

/** The provider can't be used on this build or phone. */
export class ProviderUnavailableError extends Error {
  name = "ProviderUnavailableError";
}

/** The provider failed in a way the user can retry. */
export class ProviderFailedError extends Error {
  name = "ProviderFailedError";
}

const appleServicesId =
  process.env.EXPO_PUBLIC_APPLE_SERVICES_ID ?? "ng.monimata.signin";

/** The redirect the hub's Apple callback sends to (app.json `scheme`). */
export const APPLE_REDIRECT = "monimata-mobile://auth/apple";

// ── Google ────────────────────────────────────────────────────────────────────

let googleConfigured = false;

export async function googleSignInRequest(): Promise<GoogleSignInRequest | null> {
  if (!googleConfigured) {
    // The ID token is addressed to the web client, which the hub accepts.
    GoogleSignin.configure({
      webClientId: googleClientIds.web,
      iosClientId: googleClientIds.ios,
    });
    googleConfigured = true;
  }
  try {
    if (Platform.OS === "android") {
      await GoogleSignin.hasPlayServices({
        showPlayServicesUpdateDialog: true,
      });
    }
    const response = await GoogleSignin.signIn();
    if (!isSuccessResponse(response)) return null;
    const { idToken, user } = response.data;
    // Show the account chooser again next time.
    void GoogleSignin.signOut().catch(() => {});
    if (!idToken)
      throw new ProviderFailedError("Google didn't return a token.");
    return {
      id_token: idToken,
      first_name: user.givenName,
      last_name: user.familyName,
    };
  } catch (error) {
    if (isErrorWithCode(error)) {
      if (error.code === statusCodes.IN_PROGRESS) return null;
      if (error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        throw new ProviderUnavailableError(
          "Google sign-in needs Google Play services on this phone.",
        );
      }
    }
    if (error instanceof ProviderFailedError) throw error;
    throw new ProviderFailedError("Couldn't sign in with Google.", {
      cause: error,
    });
  }
}

// ── Apple ─────────────────────────────────────────────────────────────────────

/**
 * Apple puts the nonce it's given into the identity token. We give it the
 * SHA-256 of a random value and send the hub the value itself, so a token
 * seen by anyone else can't be replayed.
 */
async function newNonce(): Promise<{ raw: string; hashed: string }> {
  const raw = `${Crypto.randomUUID()}${Crypto.randomUUID()}`.replace(/-/g, "");
  const hashed = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    raw,
  );
  return { raw, hashed };
}

export async function appleSignInRequest(): Promise<AppleSignInRequest | null> {
  return Platform.OS === "ios" ? appleNative() : appleWeb();
}

/** iOS: the system Sign in with Apple sheet. */
async function appleNative(): Promise<AppleSignInRequest | null> {
  if (!(await AppleAuthentication.isAvailableAsync())) {
    throw new ProviderUnavailableError(
      "Sign in with Apple isn't available on this device.",
    );
  }
  const nonce = await newNonce();
  try {
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce: nonce.hashed,
    });
    if (!credential.identityToken) {
      throw new ProviderFailedError("Apple didn't return a token.");
    }
    return {
      identity_token: credential.identityToken,
      nonce: nonce.raw,
      authorization_code: credential.authorizationCode,
      first_name: credential.fullName?.givenName ?? null,
      last_name: credential.fullName?.familyName ?? null,
    };
  } catch (error) {
    if ((error as { code?: string }).code === "ERR_REQUEST_CANCELED") {
      return null;
    }
    if (error instanceof ProviderFailedError) throw error;
    throw new ProviderFailedError("Couldn't sign in with Apple.", {
      cause: error,
    });
  }
}

/**
 * Android: Apple's web sign-in in a browser tab. Apple posts the result to
 * the hub's callback, which redirects to APPLE_REDIRECT; `state` ties that
 * redirect to this request.
 */
async function appleWeb(): Promise<AppleSignInRequest | null> {
  const hub = requireUrl(authUrl, "EXPO_PUBLIC_CONSOLE_URL");
  const redirectUri = `${hub}/auth/apple/callback`;
  const nonce = await newNonce();
  const state = Crypto.randomUUID();
  const query = [
    ["client_id", appleServicesId],
    ["redirect_uri", redirectUri],
    ["response_type", "code id_token"],
    ["response_mode", "form_post"],
    ["scope", "name email"],
    ["state", state],
    ["nonce", nonce.hashed],
  ]
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join("&");
  const result = await WebBrowser.openAuthSessionAsync(
    `https://appleid.apple.com/auth/authorize?${query}`,
    APPLE_REDIRECT,
  );
  if (result.type !== "success") return null;

  const params = Linking.parse(result.url).queryParams ?? {};
  const value = (key: string) => {
    const v = params[key];
    return typeof v === "string" ? v : undefined;
  };
  if (value("error") === "user_cancelled_authorize") return null;
  if (value("state") !== state) {
    throw new ProviderFailedError("Apple's reply didn't match the request.");
  }
  const identityToken = value("id_token");
  if (!identityToken) {
    throw new ProviderFailedError("Apple didn't return a token.");
  }
  let name: { firstName?: string; lastName?: string } = {};
  try {
    name = JSON.parse(value("user") ?? "{}").name ?? {};
  } catch {
    // Apple sends the name only the first time; without it the hub keeps
    // what it has.
  }
  return {
    identity_token: identityToken,
    nonce: nonce.raw,
    authorization_code: value("code") ?? null,
    redirect_uri: redirectUri,
    first_name: name.firstName ?? null,
    last_name: name.lastName ?? null,
  };
}
