/**
 * Encrypted on-device storage (ADR 0001): MMKV with AES-256, its key kept in
 * the iOS Keychain / Android Keystore through SecureStore.
 *
 * - The device store holds what survives sign-out: settings and which user's
 *   data is on the phone.
 * - Each user has a store of their own for the query cache and user-scoped
 *   state. It is deleted on sign-out and emptied at sign-in.
 */
import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import { createMMKV, deleteMMKV, type MMKV } from "react-native-mmkv";

const KEY_ID = "mm_storage_key_v1";
const DEVICE_ID = "device";

/** Stays on this device: not restored from a backup onto another phone. */
export const secureStoreOptions: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

let storageKey: string | undefined;
const openStores = new Map<string, MMKV>();
/** The MMKV instance behind each guarded store. */
const rawStores = new WeakMap<MMKV, MMKV>();
/** Stores whose files are deleted: using one again would crash natively. */
const deletedStores = new WeakSet<MMKV>();

/**
 * MMKV crashes the whole app (a native segfault, no JS stack) when a store
 * is used after `deleteMMKV`. Each store we hand out throws a JS error in
 * that case instead, which says which store and where from.
 */
function guarded(store: MMKV, id: string): MMKV {
  return new Proxy(store, {
    get(target, property) {
      const value: unknown = Reflect.get(target, property);
      if (typeof value !== "function") {
        if (deletedStores.has(target)) throw usedAfterDelete(id);
        return value;
      }
      return (...args: unknown[]) => {
        if (deletedStores.has(target)) throw usedAfterDelete(id);
        return (value as (...a: unknown[]) => unknown).apply(target, args);
      };
    },
  });
}

function usedAfterDelete(id: string): Error {
  return new Error(`The storage "${id}" was used after it was deleted.`);
}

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
  const raw = createMMKV({
    id,
    encryptionKey: key,
    encryptionType: "AES-256",
  });
  const store = guarded(raw, id);
  openStores.set(id, store);
  rawStores.set(store, raw);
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

/** Erases a user's store from the phone. */
export function deleteUserStorage(userId: string): void {
  const id = userStoreId(userId);
  const { store } = open(id);
  store.clearAll();
  openStores.delete(id);
  deletedStores.add(rawStores.get(store) ?? store);
  deleteMMKV(id);
}

function userStoreId(userId: string): string {
  return `user.${userId}`;
}
