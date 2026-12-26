// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The phone's own unlock (expo-local-authentication), for tests. Register it
 * in a test file:
 *
 *   jest.mock("expo-local-authentication", () =>
 *     jest.requireActual("@/test/phoneUnlock").phoneUnlockMock());
 */
const g = globalThis as unknown as {
  __phoneUnlock?: {
    screenLock: boolean;
    gives: boolean;
    silent: boolean;
    asked: string[];
  };
};

export const phoneUnlock = (g.__phoneUnlock ??= {
  /** The phone has a PIN, pattern or password. */
  screenLock: true,
  /** The user gives their fingerprint, face or PIN; false dismisses it. */
  gives: true,
  /** Something closed the prompt, and it never answers (Android). */
  silent: false,
  /** What each prompt said. */
  asked: [],
});

export function resetPhoneUnlock(): void {
  Object.assign(phoneUnlock, {
    screenLock: true,
    gives: true,
    silent: false,
    asked: [],
  });
}

export function phoneUnlockMock() {
  /** A prompt that hasn't answered turns away the next, until it's cancelled. */
  let stuck = false;
  return {
    SecurityLevel: { NONE: 0, SECRET: 1 },
    getEnrolledLevelAsync: () =>
      Promise.resolve(phoneUnlock.screenLock ? 1 : 0),
    cancelAuthenticate: () => {
      stuck = false;
      return Promise.resolve();
    },
    authenticateAsync: ({ promptMessage }: { promptMessage: string }) => {
      if (stuck) {
        return Promise.resolve({ success: false, error: "app_cancel" });
      }
      if (phoneUnlock.silent) {
        stuck = true;
        return new Promise(() => {});
      }
      phoneUnlock.asked.push(promptMessage);
      return Promise.resolve(
        phoneUnlock.gives
          ? { success: true }
          : { success: false, error: "user_cancel" },
      );
    },
  };
}
