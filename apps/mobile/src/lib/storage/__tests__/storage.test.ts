// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { launchApp, phone, storeFile, wipePhone } from "@/test/phone";

const KEY_ID = "mm_storage_key_v1";

beforeEach(() => wipePhone());

it("creates the encryption key once and keeps it in the keychain", () => {
  launchApp().storage.deviceStorage().set("settings.theme", "dark");
  const key = phone.keychain.get(KEY_ID);
  // AES-256 takes a 32-byte key.
  expect(key).toHaveLength(32);

  const { storage } = launchApp();
  expect(storage.deviceStorage().getString("settings.theme")).toBe("dark");
  expect(phone.keychain.get(KEY_ID)).toBe(key);
});

it("clears the device store when its key is new", () => {
  // Say, files restored from a backup onto a phone whose keychain lacks the key.
  phone.files.set("device", new Map([["session.userId", "user-ada"]]));
  const { storage } = launchApp();
  expect(storage.deviceStorage().getAllKeys()).toEqual([]);
});

it("keeps each user's data in a store of its own", () => {
  const { storage } = launchApp();
  storage.deviceStorage().set("settings.theme", "dark");
  storage.userStorage("user-ada").set("plan", "ada's");
  storage.userStorage("user-bayo").set("plan", "bayo's");

  storage.eraseUserStorage("user-ada");

  expect(storeFile("user.user-ada")?.size).toBe(0);
  expect(storage.userStorage("user-ada").getString("plan")).toBeUndefined();
  expect(storage.userStorage("user-bayo").getString("plan")).toBe("bayo's");
  expect(storage.deviceStorage().getString("settings.theme")).toBe("dark");
});

it("erases a store but keeps it open, so a held one still works", () => {
  // react-native-mmkv keeps every store it opened and crashes natively on
  // a deleted one, so erasing never deletes.
  const { storage } = launchApp();
  const held = storage.userStorage("user-ada");
  held.set("plan", "ada's");

  storage.eraseUserStorage("user-ada");

  expect(held.getString("plan")).toBeUndefined();
  held.set("plan", "again");
  expect(storage.userStorage("user-ada")).toBe(held);
  expect(storeFile("user.user-ada")?.get("plan")).toBe("again");
});
