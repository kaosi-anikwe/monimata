// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * App lock: MoniMata asks for the phone's own unlock (fingerprint, face or
 * PIN) when it opens, and when it comes back after a minute away. Off until
 * the user turns it on.
 *
 * It belongs to the signed-in user on this phone, so signing out ends it. It
 * leans on the phone's screen lock, which always has a PIN, pattern or
 * password behind it, so nobody is locked out by a wet finger.
 *
 * With it on, the app is also covered whenever it isn't in front, so that
 * coming back never shows a screen before asking.
 */
import {
  authenticateAsync,
  cancelAuthenticate,
  getEnrolledLevelAsync,
  SecurityLevel,
} from "expo-local-authentication";
import { AppState, Platform } from "react-native";
import { create } from "zustand";

import { useSession } from "../auth/session";
import { userStorage } from "../storage/storage";
import { appSwitcher } from "./appSwitcher";

const KEY = "lock.enabled";
/** Long enough to look something up in a bank's app and come back. */
export const AWAY_MS = 60_000;

type AppLock = {
  enabled: boolean;
  /** Waiting for the phone's unlock. */
  locked: boolean;
  /** Not in front, so hidden, but not asking for anything yet. */
  covered: boolean;
  /**
   * Ask without a tap, once the app is in front: whenever it opens or comes
   * back locked. Whoever dismisses the phone's unlock has a button for it.
   */
  asks: boolean;
};

const OPEN: AppLock = {
  enabled: false,
  locked: false,
  covered: false,
  asks: false,
};

export const useAppLock = create<AppLock>()(() => OPEN);

useAppLock.subscribe(({ enabled }, previous) => {
  if (enabled !== previous.enabled) appSwitcher?.setHidden(enabled);
});

/** When the app left the front, while it's away. */
let leftAt: number | null = null;
/** When the phone's unlock was last dismissed. */
let dismissedAt = 0;
/** Closing a PIN page of its own brings the app back within this. */
const CLOSING_MS = 500;

export type AskResult = "passed" | "refused" | "noScreenLock";

/** The phone's unlock, while it shows. */
let asking: { since: number; answer: Promise<AskResult> } | null = null;
/** How long it takes to come up, at most. */
const OPENING_MS = 1000;

// The phone opens a session it kept: that's the app starting, so it locks. A
// new sign-in has just proved who it is, and starts with nothing stored.
useSession.subscribe(({ status, userId }, previous) => {
  if (status === previous.status) return;
  leftAt = null;
  if (status !== "signedIn" || !userId) {
    useAppLock.setState(OPEN);
    return;
  }
  const enabled = userStorage(userId).getBoolean(KEY) ?? false;
  const locked = enabled && previous.status === "restoring";
  // A push can start the app without showing it.
  const covered = locked && AppState.currentState === "background";
  useAppLock.setState({ enabled, locked, covered, asks: locked });
});

AppState.addEventListener("change", (status) => {
  const { enabled, locked } = useAppLock.getState();
  if (status !== "active") {
    if (!enabled) return;
    if (status === "background") leftAt ??= Date.now();
    // iOS is "inactive" first, and takes the app switcher's picture after it.
    // Face ID makes it inactive too, over a screen that's already in view.
    else if (asking) return;
    useAppLock.setState({ covered: true });
    return;
  }
  const wasAway = leftAt !== null;
  const away = leftAt === null ? 0 : Date.now() - leftAt;
  leftAt = null;
  // Less than nothing: the phone's clock was turned back meanwhile.
  const tooLong = away >= AWAY_MS || away < 0;
  if (!enabled || !(tooLong || (locked && wasAway))) {
    useAppLock.setState({ covered: false });
    return;
  }
  // Android shows the PIN on another screen on older phones, and dismissing it
  // comes back here too: asking then would never let go.
  const asks = Date.now() - dismissedAt > CLOSING_MS;
  useAppLock.setState({ covered: false, locked: true, asks });
});

/** Shows the phone's unlock. A second tap while it opens joins the first. */
function askPhone(message: string): Promise<AskResult> {
  if (asking && Date.now() - asking.since < OPENING_MS) return asking.answer;
  const ask = { since: Date.now(), answer: showUnlock(message) };
  asking = ask;
  void ask.answer.finally(() => {
    if (asking === ask) asking = null;
  });
  return ask.answer;
}

async function showUnlock(message: string): Promise<AskResult> {
  try {
    if ((await getEnrolledLevelAsync()) === SecurityLevel.NONE) {
      return "noScreenLock";
    }
    // On Android one that something else closed never answers, and turns away
    // every later one. Nobody can ask again while it's in view, so it's gone.
    if (Platform.OS === "android") await cancelAuthenticate();
    const result = await authenticateAsync({ promptMessage: message });
    if (!result.success) {
      dismissedAt = Date.now();
      return "refused";
    }
    // Android's PIN page is another screen, so the app was away for it.
    leftAt = null;
    return "passed";
  } catch {
    return "refused";
  }
}

function store(enabled: boolean): void {
  const { userId } = useSession.getState();
  if (userId) userStorage(userId).set(KEY, enabled);
  useAppLock.setState({ enabled });
}

/** Asks for the phone's unlock, and opens the app when it's given. */
export async function unlock(): Promise<void> {
  useAppLock.setState({ asks: false });
  const result = await askPhone("Unlock MoniMata");
  // The phone's screen lock was removed, which takes its PIN. There's nothing
  // left to ask for, so the lock goes too.
  if (result === "noScreenLock") store(false);
  if (result !== "refused") useAppLock.setState({ locked: false });
}

/**
 * Turns the lock on or off once the phone's unlock is given: on, to know it
 * works; off, so that someone handed an open app can't.
 */
export async function setAppLock(enabled: boolean): Promise<AskResult> {
  const result = await askPhone(
    enabled ? "Turn on app lock" : "Turn off app lock",
  );
  if (result === "passed" || (!enabled && result === "noScreenLock")) {
    store(enabled);
    return "passed";
  }
  return result;
}
