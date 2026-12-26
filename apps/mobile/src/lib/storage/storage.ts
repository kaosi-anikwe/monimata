// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Encrypted on-device storage (ADR 0001): MMKV with AES-256, its key kept in
 * the iOS Keychain / Android Keystore through SecureStore.
 *
 * - The device store holds what survives sign-out: settings and which user's
 *   data is on the phone.
 * - Each user has a store of their own for the query cache and user-scoped
 *   state. It is erased on sign-out and at sign-in.
 *
 * A store is never deleted (`deleteMMKV`): react-native-mmkv keeps every
 * store it opened, checking each when the app returns to the foreground and
 * trimming each on a memory warning, and either crashes the app natively on
 * a deleted one. So erasing empties a store and keeps it open.
 */
import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import { createMMKV, type MMKV } from "react-native-mmkv";

const KEY_ID = "mm_storage_key_v1";
const DEVICE_ID = "device";

/** Stays on this device: not restored from a backup onto another phone. */
export const secureStoreOptions: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

let storageKey: string | undefined;
const openStores = new Map<string, MMKV>();

/** AES-256 takes a 32-byte key: 24 random bytes are 32 base64 characters. */
function newKey(): string {
  return btoa(String.fromCharCode(...Crypto.getRandomBytes(24)));
}

function getStorageKey(): { key: string; created: boolean } {
  if (storageKey) return { key: storageKey, created: false };
  let key = SecureStore.getItem(KEY_ID, secureStoreOptions);
  const created = !key;
  if (!key) {
    key = newKey();
    SecureStore.setItem(KEY_ID, key, secureStoreOptions);
  }
  storageKey = key;
  return { key, created };
}

function open(id: string): { store: MMKV; newKey: boolean } {
  const existing = openStores.get(id);
  if (existing) return { store: existing, newKey: false };
  const { key, created } = getStorageKey();
  const store = createMMKV({
    id,
    encryptionKey: key,
    encryptionType: "AES-256",
  });
  openStores.set(id, store);
  return { store, newKey: created };
}

/** Survives sign-out. */
export function deviceStorage(): MMKV {
  const { store, newKey } = open(DEVICE_ID);
  // A new key means anything already on disk (say, restored from a backup)
  // was written with a key this phone doesn't have.
  if (newKey) store.clearAll();
  return store;
}

/** The signed-in user's store: their query cache and user-scoped state. */
export function userStorage(userId: string): MMKV {
  return open(userStoreId(userId)).store;
}

/** Erases everything in a user's store, and shrinks its file to empty. */
export function eraseUserStorage(userId: string): void {
  const { store } = open(userStoreId(userId));
  store.clearAll();
  store.trim();
}

function userStoreId(userId: string): string {
  return `user.${userId}`;
}
