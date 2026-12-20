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

  storage.deleteUserStorage("user-ada");

  expect(storeFile("user.user-ada")).toBeUndefined();
  expect(storage.userStorage("user-ada").getString("plan")).toBeUndefined();
  expect(storage.userStorage("user-bayo").getString("plan")).toBe("bayo's");
  expect(storage.deviceStorage().getString("settings.theme")).toBe("dark");
});

it("refuses a deleted store instead of crashing", () => {
  const { storage } = launchApp();
  const old = storage.userStorage("user-ada");
  old.set("plan", "ada's");

  storage.deleteUserStorage("user-ada");

  // MMKV itself segfaults here; ours throws, saying which store.
  expect(() => old.set("plan", "again")).toThrow(
    'The storage "user.user-ada" was used after it was deleted.',
  );
  expect(() => old.getString("plan")).toThrow(/used after it was deleted/);
  // Opening it again gives a new, working store.
  storage.userStorage("user-ada").set("plan", "new");
  expect(storeFile("user.user-ada")?.get("plan")).toBe("new");
});
