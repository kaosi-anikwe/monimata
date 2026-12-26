// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The session's tokens, kept in the iOS Keychain / Android Keystore. The access
 * token is also held in memory so each request doesn't read the keychain.
 */
import * as SecureStore from "expo-secure-store";

import { secureStoreOptions } from "../storage/storage";
import type { TokenPair } from "./types";

const ACCESS_KEY = "mm_access_token";
const REFRESH_KEY = "mm_refresh_token";

/** `undefined` until first read from the keychain; `null` when there is none. */
let accessToken: string | null | undefined;

let listener: (token: string | null) => void = () => {};

/** Told of every new access token (or none), so the session can read its claims. */
export function onAccessToken(next: (token: string | null) => void): void {
  listener = next;
}

export async function getAccessToken(): Promise<string | null> {
  if (accessToken === undefined) {
    accessToken = await SecureStore.getItemAsync(
      ACCESS_KEY,
      secureStoreOptions,
    );
  }
  return accessToken;
}

export function getRefreshToken(): Promise<string | null> {
  return SecureStore.getItemAsync(REFRESH_KEY, secureStoreOptions);
}

export async function saveTokens(tokens: TokenPair): Promise<void> {
  accessToken = tokens.access_token;
  listener(accessToken);
  await Promise.all([
    SecureStore.setItemAsync(
      ACCESS_KEY,
      tokens.access_token,
      secureStoreOptions,
    ),
    SecureStore.setItemAsync(
      REFRESH_KEY,
      tokens.refresh_token,
      secureStoreOptions,
    ),
  ]);
}

/** A new access token alone, as the hub's subscription check returns. */
export async function saveAccessToken(token: string): Promise<void> {
  accessToken = token;
  listener(accessToken);
  await SecureStore.setItemAsync(ACCESS_KEY, token, secureStoreOptions);
}

export async function clearTokens(): Promise<void> {
  accessToken = null;
  listener(null);
  await Promise.all([
    SecureStore.deleteItemAsync(ACCESS_KEY, secureStoreOptions),
    SecureStore.deleteItemAsync(REFRESH_KEY, secureStoreOptions),
  ]);
}
