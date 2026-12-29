// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Push notifications: the phone's permission, its Expo push token
 * on the API (`PUT /devices`, with the phone's time zone, which quiet hours
 * and daily limits follow, and whether it hides amounts), how a push that
 * arrives while the app is open is shown, and the buttons on one.
 *
 * What a push opens, and the Nudges list it refreshes, belong to
 * `features/nudges`; this module only reads what a push carries.
 */
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import { useQuery } from "@tanstack/react-query";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef } from "react";
import { Platform } from "react-native";

import { apiRequest } from "../api/client";
import { setAppHeaders } from "../api/fetch";
import { onSignOut, useSession } from "../auth/session";
import { apiUrl } from "../config";
import { useAmountsHidden } from "../preferences/amounts";
import { deviceStorage } from "../storage/storage";
import { iosButtons } from "./iosButtons";

/** Device store key: the token this phone last gave the API. */
const TOKEN_KEY = "push.token";
/** Device store key: set from sign-out until the phone has given up its token. */
const LEAVING_KEY = "push.leaving";
const DEFAULT_ZONE = "Africa/Lagos";

/**
 * Android channels, one per push switch in Notifications settings, so the
 * phone's own settings can silence one without the other. The API names the
 * channel in each push.
 */
const CHANNELS = [
  {
    id: "nudges",
    name: "Nudges",
    description: "When your spending, budget or targets need you.",
  },
  {
    id: "updates",
    name: "Updates",
    description: "Statements, receipts and bank alerts that need you.",
  },
  {
    id: "transactions",
    name: "Transactions",
    description: "Each one that comes in, and where it was filed.",
  },
] as const;

export type PushButton = "confirm" | "change" | "assign";

/** The sets of buttons a push can have, by the name the API gives each. */
const BUTTONS: Record<string, readonly { id: PushButton; title: string }[]> = {
  tx_confirm: [
    { id: "confirm", title: "Confirm" },
    { id: "change", title: "Change" },
  ],
  tx_choose: [{ id: "change", title: "Choose category" }],
  tx_change: [{ id: "change", title: "Change" }],
  tx_assign: [{ id: "assign", title: "Assign" }],
};

/** What the API puts in a push's `data` (docs/NUDGE_DSL.md, "Push Data Shape"). */
export type PushData = {
  nudge_id?: string;
  user_id?: string;
  plan_id?: string | null;
  kind?: "nudge" | "update" | "transaction";
  trigger_type?: string;
  /** Where the push points: a NudgeScreen. */
  screen?: string;
  /** What it's about; for a transaction, where the push says it's filed. */
  category_id?: string | null;
  /** The account it's about: opens the account. */
  account_id?: string | null;
  transaction_id?: string | null;
  /** An invite to a plan: opens it. */
  invite_code?: string | null;
  /** Alerts waiting for an account: opens them. */
  held_key?: string | null;
};

export function pushData(notification: Notifications.Notification): PushData {
  return (notification.request.content.data ?? {}) as PushData;
}

/** A push the user tapped, or pressed a button on. */
export type AnsweredPush = {
  id: string;
  title: string | null;
  data: PushData;
  /** Null for a tap on the push itself. */
  button: PushButton | null;
};

function answered(response: Notifications.NotificationResponse): AnsweredPush {
  const { request } = response.notification;
  const pressed = Object.values(BUTTONS)
    .flat()
    .find((button) => button.id === response.actionIdentifier);
  return {
    id: request.identifier,
    title: request.content.title,
    data: pushData(response.notification),
    button: pressed?.id ?? null,
  };
}

/** A push for whoever is signed in now, not an earlier user of the phone. */
export function isForSignedInUser(data: PushData): boolean {
  const { status, userId } = useSession.getState();
  return status === "signedIn" && !!userId && data.user_id === userId;
}

/** The rest open the screen they need. */
function worksInBackground(button: PushButton): boolean {
  return button === "confirm";
}

const BACKGROUND_TASK = "push-button";

/**
 * While the app isn't on screen: calls `onArrived` for a push, or for one taken
 * back, when there's a widget on the home screen; and on Android `onAnswered`
 * when the user presses a button that leaves the app closed. Call while the
 * app's code loads (index.js): the phone starts it with no screen to do so.
 */
export function onPushInBackground({
  onArrived,
  onAnswered,
}: {
  onArrived: () => Promise<void>;
  onAnswered: (push: AnsweredPush) => Promise<void>;
}): void {
  if (Platform.OS === "ios") {
    iosButtons?.addListener("onArrived", () => {
      // iOS may pause the app as soon as it's told this is done.
      void onArrived().finally(() => iosButtons?.arrivalDone());
    });
  }
  if (Platform.OS !== "android") return;
  // iOS builds leave this module out (package.json), so it can't be imported.
  const { defineTask } =
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require("expo-task-manager") as typeof import("expo-task-manager");
  defineTask<Notifications.NotificationTaskPayload>(
    BACKGROUND_TASK,
    async ({ data }) => {
      if (!data) return;
      if (!("actionIdentifier" in data)) return onArrived();
      // As the phone sent it: a listener would get its data parsed.
      const { content } = data.notification.request;
      const raw = (content as { dataString?: string }).dataString;
      if (raw) content.data = JSON.parse(raw) as Record<string, unknown>;
      await onAnswered(answered(data));
    },
  );
  Notifications.registerTaskAsync(BACKGROUND_TASK).catch(() => {});
}

/** Takes a push off the phone: pressing a button on Android leaves it there. */
export async function dismissPush(id: string): Promise<void> {
  await Notifications.dismissNotificationAsync(id).catch(() => {});
}

/** Puts a push back, now saying `body`, with a Confirm to try again. */
export async function showPushAgain(
  push: AnsweredPush,
  body: string,
): Promise<void> {
  await Notifications.scheduleNotificationAsync({
    identifier: push.id,
    content: {
      title: push.title,
      body,
      data: push.data,
      categoryIdentifier: "tx_confirm",
      ...(push.data.account_id
        ? { threadIdentifier: `account-${push.data.account_id}` }
        : {}),
    },
    trigger: { channelId: "transactions" },
  });
}

/** One set at a time: given several at once, an iPhone loses some. */
async function setUpButtons(): Promise<void> {
  for (const [set, buttons] of Object.entries(BUTTONS)) {
    await Notifications.setNotificationCategoryAsync(
      set,
      buttons.map(({ id, title }) => ({
        identifier: id,
        buttonTitle: title,
        options: { opensAppToForeground: !worksInBackground(id) },
      })),
    ).catch(() => {});
  }
}

/** Each says which pushes the screen in front is showing the news of itself. */
const onScreen = new Set<(data: PushData) => boolean>();

/**
 * While the screen that calls this is in front, pushes that `match` don't
 * show: it says the same itself.
 */
export function useShownOnScreen(match: (data: PushData) => boolean): void {
  const latest = useRef(match);
  useEffect(() => {
    latest.current = match;
  });
  useFocusEffect(
    useCallback(() => {
      const shows = (data: PushData) => latest.current(data);
      onScreen.add(shows);
      return () => void onScreen.delete(shows);
    }, []),
  );
}

let setUp = false;

/** Call once at start-up. */
export function setUpNotifications(): void {
  if (setUp) return;
  setUp = true;
  // In the foreground, a push for the signed-in user shows as a banner; one
  // meant for someone who used the phone before is dropped, and so is one the
  // screen in front is showing already.
  Notifications.setNotificationHandler({
    handleNotification: async (notification) => {
      const data = pushData(notification);
      const show =
        isForSignedInUser(data) && ![...onScreen].some((shows) => shows(data));
      return {
        shouldShowBanner: show,
        shouldShowList: show,
        shouldPlaySound: show,
        shouldSetBadge: false,
      };
    },
  });
  // Android 13 only shows the permission prompt once a channel exists.
  if (Platform.OS === "android") {
    for (const channel of CHANNELS) {
      void Notifications.setNotificationChannelAsync(channel.id, {
        name: channel.name,
        description: channel.description,
        importance: AndroidImportance.HIGH,
        lightColor: "#2D6A2D",
      }).catch(() => {});
    }
  }
  if (apiUrl) iosButtons?.confirmAt(`${apiUrl}/pushes/confirm`);
  void setUpButtons();
  onSignOut(forgetDevice);
  // Signed out offline: the phone couldn't give up its token then.
  if (deviceStorage().getBoolean(LEAVING_KEY)) {
    inTurn(giveUpToken).catch(() => {});
  }
}

export type PushPermission = {
  status: "granted" | "denied" | "undetermined";
  /** False once the phone won't show its prompt again: only its settings can allow it. */
  canAskAgain: boolean;
};

export async function pushPermission(): Promise<PushPermission> {
  const { status, canAskAgain } = await Notifications.getPermissionsAsync();
  return { status, canAskAgain };
}

/**
 * The permission, read again whenever the app comes back to the foreground
 * (it may have changed in the phone's settings). Not kept on the phone.
 */
export function usePushPermission() {
  const query = useQuery({
    queryKey: ["device", "push-permission"],
    queryFn: pushPermission,
    meta: { persist: false },
  });
  return {
    permission: query.data ?? null,
    refresh: async () => {
      await query.refetch();
    },
  };
}

/**
 * Shows the phone's permission prompt, and registers the phone when it's
 * allowed. True when pushes are allowed.
 */
export async function askForPush(): Promise<boolean> {
  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== "granted") return false;
  await registerDevice().catch(() => {});
  return true;
}

/** The phone's IANA time zone, which the API runs quiet hours by. */
export function phoneTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || DEFAULT_ZONE;
  } catch {
    return DEFAULT_ZONE;
  }
}

let lastJob: Promise<unknown> = Promise.resolve();

/**
 * Runs one job on the push token at a time. An expired sign-in is found out
 * at app start, just as the phone registers: finishing after the sign-out,
 * that would bring the pushes back.
 */
function inTurn(job: () => Promise<void>): Promise<void> {
  const run = lastJob.then(job);
  lastJob = run.catch(() => {});
  return run;
}

/**
 * Gives the API this phone's push token, its time zone, and whether it hides
 * amounts, when pushes are allowed. Run at sign-in, at each app start (a token
 * can change, and the API keeps the time zone of the phone used last), and when
 * the user hides or shows amounts.
 */
export function registerDevice(): Promise<void> {
  return inTurn(async () => {
    if (Platform.OS !== "ios" && Platform.OS !== "android") return;
    const { userId } = useSession.getState();
    const signedOut = () => useSession.getState().userId !== userId;
    const { status } = await Notifications.getPermissionsAsync();
    if (!userId || status !== "granted") return;
    const projectId = Constants.expoConfig?.extra?.eas?.projectId as
      string | undefined;
    const { data: token } = await Notifications.getExpoPushTokenAsync({
      projectId,
    });
    // `forgetDevice` is next in line, and gives this token up.
    if (signedOut()) return;
    await apiRequest("put", "/devices", {
      body: {
        token,
        platform: Platform.OS,
        time_zone: phoneTimeZone(),
        hide_amounts: useAmountsHidden.getState().hidden,
      },
    });
    deviceStorage().set(TOKEN_KEY, token);
    if (!signedOut()) deviceStorage().remove(LEAVING_KEY);
  });
}

/** The phone's token stops working, so nothing sent to it arrives. */
async function giveUpToken(): Promise<void> {
  // Otherwise Expo gives the old registration a new token at the next start.
  await Notifications.setAutoServerRegistrationEnabledAsync(false);
  await Notifications.unregisterForNotificationsAsync();
  deviceStorage().remove(LEAVING_KEY);
}

/**
 * At sign-out: this user's pushes stop coming to this phone, and those on it
 * go. The phone gives up its token, which works even when the session has
 * expired and the API can't be told; when it can, it forgets the phone at once.
 */
function forgetDevice(accessToken: string | null): Promise<void> {
  void Notifications.dismissAllNotificationsAsync().catch(() => {});
  // Kept until it's done, in case the app is closed first.
  deviceStorage().set(LEAVING_KEY, true);
  return inTurn(async () => {
    const token = deviceStorage().getString(TOKEN_KEY);
    deviceStorage().remove(TOKEN_KEY);
    await Promise.all([
      giveUpToken(),
      token && accessToken ? removeDevice(token, accessToken) : null,
    ]);
  });
}

async function removeDevice(token: string, accessToken: string): Promise<void> {
  if (!apiUrl) return;
  const headers = new Headers({ Authorization: `Bearer ${accessToken}` });
  setAppHeaders(headers);
  await fetch(`${apiUrl}/devices/${encodeURIComponent(token)}`, {
    method: "DELETE",
    headers,
  });
}

/** Calls `listener` with each push that arrives while the app is open. */
export function onPushReceived(listener: (data: PushData) => void): () => void {
  const subscription = Notifications.addNotificationReceivedListener(
    (notification) => listener(pushData(notification)),
  );
  return () => subscription.remove();
}

/**
 * Calls `listener` when the user taps a push or presses one of its buttons:
 * one that started the app (handled once), and each one after. One that
 * `onPushInBackground` hears about can come here too.
 */
export function onPushAnswered(
  listener: (push: AnsweredPush) => void,
): () => void {
  const last = Notifications.getLastNotificationResponse();
  if (last) {
    Notifications.clearLastNotificationResponse();
    listener(answered(last));
  }
  const subscription = Notifications.addNotificationResponseReceivedListener(
    (response) => {
      Notifications.clearLastNotificationResponse();
      listener(answered(response));
    },
  );
  return () => subscription.remove();
}
