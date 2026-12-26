// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/** App lock: when it asks for the phone's unlock, and when it doesn't. */
import { AppState, Platform, type AppStateStatus } from "react-native";

import { ada } from "@/test/authHub";
import { phoneUnlock, resetPhoneUnlock } from "@/test/phoneUnlock";

import { useSession } from "../../auth/session";
import { userStorage } from "../../storage/storage";
import { AWAY_MS, setAppLock, unlock, useAppLock } from "../appLock";

jest.mock("expo-local-authentication", () =>
  jest
    .requireActual<typeof import("@/test/phoneUnlock")>("@/test/phoneUnlock")
    .phoneUnlockMock(),
);

const mockSetHidden = jest.fn();
jest.mock("../appSwitcher", () => ({
  appSwitcher: { setHidden: (hidden: boolean) => mockSetHidden(hidden) },
}));

const listeners = jest
  .mocked(AppState.addEventListener)
  .mock.calls.filter(([type]) => type === "change")
  .map(([, listener]) => listener);

function goes(...states: AppStateStatus[]) {
  for (const state of states) for (const listener of listeners) listener(state);
}

const lock = () => useAppLock.getState();
const session = (status: "restoring" | "signedIn" | "signedOut") =>
  useSession.setState({
    status,
    userId: status === "signedIn" ? ada.id : null,
  });

/** The phone starts the app with Ada signed in. */
function opens() {
  session("restoring");
  session("signedIn");
}

beforeEach(() => {
  jest.useFakeTimers({ now: new Date("2026-12-26T09:00:00Z") });
  resetPhoneUnlock();
  session("signedOut");
  userStorage(ada.id).clearAll();
  opens();
});

afterEach(() => jest.useRealTimers());

const later = (ms: number) => jest.setSystemTime(Date.now() + ms);

test("it's off until the user turns it on, which asks for their unlock", async () => {
  expect(lock()).toMatchObject({ enabled: false, locked: false });
  goes("inactive", "background");
  expect(lock().covered).toBe(false);
  goes("active");

  expect(await setAppLock(true)).toBe("passed");
  expect(phoneUnlock.asked).toEqual(["Turn on app lock"]);
  expect(lock()).toMatchObject({ enabled: true, locked: false });
});

test("dismissing the unlock leaves it as it was, on or off", async () => {
  phoneUnlock.gives = false;
  expect(await setAppLock(true)).toBe("refused");
  expect(lock().enabled).toBe(false);

  phoneUnlock.gives = true;
  await setAppLock(true);
  phoneUnlock.gives = false;
  expect(await setAppLock(false)).toBe("refused");
  expect(lock().enabled).toBe(true);
});

test("a phone with no screen lock can't turn it on", async () => {
  phoneUnlock.screenLock = false;
  expect(await setAppLock(true)).toBe("noScreenLock");
  expect(lock().enabled).toBe(false);
  expect(phoneUnlock.asked).toEqual([]);
});

test("the app opens locked, and asks once by itself", async () => {
  await setAppLock(true);
  opens();
  expect(lock()).toMatchObject({ locked: true, asks: true });

  phoneUnlock.gives = false;
  await unlock();
  // Dismissing Face ID brings the app back to the front: it doesn't ask again.
  goes("inactive", "active");
  expect(lock()).toMatchObject({ locked: true, asks: false });

  phoneUnlock.gives = true;
  await unlock();
  expect(lock()).toMatchObject({ locked: false, covered: false });
});

test("signing in doesn't lock it, and signing out ends it", async () => {
  await setAppLock(true);
  session("signedOut");
  expect(lock().enabled).toBe(false);
  session("signedIn");
  expect(lock().locked).toBe(false);
});

test("it's covered while away, and locks after a minute", async () => {
  await setAppLock(true);
  goes("inactive");
  expect(lock()).toMatchObject({ covered: true, locked: false });
  goes("background");
  later(AWAY_MS - 1);
  goes("active");
  expect(lock()).toMatchObject({ covered: false, locked: false });

  goes("inactive", "background");
  later(AWAY_MS);
  goes("active");
  expect(lock()).toMatchObject({ covered: false, locked: true, asks: true });
});

test("Android's app switcher shows no picture of the app while it's on", async () => {
  mockSetHidden.mockClear();
  await setAppLock(true);
  goes("background", "active");
  session("signedOut");
  expect(mockSetHidden.mock.calls).toEqual([[true], [false]]);
});

test("turning the phone's clock back doesn't get past it", async () => {
  await setAppLock(true);
  goes("background");
  later(-60 * 60_000);
  goes("active");
  expect(lock().locked).toBe(true);
});

test("coming back to a locked app asks again, however soon", async () => {
  await setAppLock(true);
  opens();
  phoneUnlock.gives = false;
  await unlock();
  later(5000);
  goes("background");
  later(1000);
  goes("active");
  expect(lock()).toMatchObject({ locked: true, asks: true });
});

test("dismissing a PIN page of its own doesn't bring it straight back", async () => {
  await setAppLock(true);
  opens();
  phoneUnlock.gives = false;
  const asked = unlock();
  goes("background");
  later(2 * AWAY_MS);
  await asked;
  goes("active");
  expect(lock()).toMatchObject({ locked: true, asks: false });
});

test("a slow PIN, on a page of its own, doesn't count as being away", async () => {
  await setAppLock(true);
  opens();
  const asked = unlock();
  goes("background");
  later(2 * AWAY_MS);
  await asked;
  goes("active");
  expect(lock()).toMatchObject({ locked: false, covered: false });
});

test("a prompt that never answers doesn't stop the next one", async () => {
  jest.replaceProperty(Platform, "OS", "android");
  await setAppLock(true);
  opens();
  phoneUnlock.silent = true;
  void unlock();
  await jest.advanceTimersByTimeAsync(5000);
  expect(lock().locked).toBe(true);
  phoneUnlock.silent = false;
  await unlock();
  expect(lock().locked).toBe(false);
  jest.restoreAllMocks();
});

test("tapping twice asks once", async () => {
  await setAppLock(true);
  opens();
  phoneUnlock.asked = [];
  await Promise.all([unlock(), unlock()]);
  expect(phoneUnlock.asked).toHaveLength(1);
});

test("Face ID over an open screen doesn't cover it, and turning the lock off uncovers it", async () => {
  await setAppLock(true);
  const asked = setAppLock(false);
  goes("inactive");
  expect(lock().covered).toBe(false);
  goes("background");
  expect(lock().covered).toBe(true);
  await asked;
  goes("active");
  expect(lock()).toMatchObject({ enabled: false, covered: false });
});

test("removing the phone's screen lock takes this one with it", async () => {
  await setAppLock(true);
  opens();
  phoneUnlock.screenLock = false;
  await unlock();
  expect(lock()).toMatchObject({ enabled: false, locked: false });
});
