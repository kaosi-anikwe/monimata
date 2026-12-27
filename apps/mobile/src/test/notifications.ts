// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * A fake expo-notifications for tests, registered in jest.setup.js. The
 * phone's permission starts undecided; `notifications.answer` is what the
 * phone's prompt answers. `deliver`, `tap` and `press` play a push arriving,
 * the user tapping one, and pressing one of its buttons; `pressInBackground`
 * presses one on Android while the app isn't on screen.
 */
type Data = Record<string, unknown>;
type Status = "granted" | "denied" | "undetermined";

export type FakeNotifications = {
  status: Status;
  canAskAgain: boolean;
  /** What the phone's prompt answers. */
  answer: Status;
  prompts: number;
  token: string;
  /** Whether a push sent to `token` arrives. */
  reachable: boolean;
  /** Whether the phone can give up its token (it needs the internet). */
  canUnregister: boolean;
  /** When set, a request for the token waits for it, as on a slow network. */
  tokenWait: Promise<void> | null;
  /** Whether Expo renews the token's registration by itself. */
  autoRegister: boolean;
  channels: string[];
  /** The buttons of each set, by its name. */
  buttons: Record<string, Button[]>;
  /** The id of the push that `tap` and `press` play. */
  pushId: string;
  /** Pushes the app took off the phone, and ones it put there itself. */
  dismissed: string[];
  shown: Shown[];
  /** Where an iPhone's Confirm is sent, once the app has said. */
  confirmAt: string | null;
  /** An iPhone's push arrives with the app in the background, and how many
   * times the app said it was done with one. */
  arrive: (() => void) | null;
  arrivalsDone: number;
  /** A push that started the app, read once. */
  lastResponse: Response | null;
};

type Button = {
  identifier: string;
  buttonTitle: string;
  options?: { opensAppToForeground?: boolean };
};
type Content = { title: string | null; data: Data; dataString?: string };
type Notification = { request: { identifier: string; content: Content } };
type Response = { actionIdentifier: string; notification: Notification };
type Shown = {
  identifier: string;
  content: { title: string | null; body: string; data: Data };
};
type Handler = {
  handleNotification: (
    n: Notification,
  ) => Promise<{ shouldShowBanner: boolean }>;
};
type Task = (event: { data: Response | object }) => Promise<void>;

const g = globalThis as unknown as {
  __notifications?: FakeNotifications;
  __pushListeners?: {
    received: Set<(n: Notification) => void>;
    responded: Set<(r: Response) => void>;
  };
  __tasks?: Record<string, Task>;
  __pushHandler?: { current: Handler | null };
};

export const notifications: FakeNotifications = (g.__notifications ??= {
  status: "undetermined",
  canAskAgain: true,
  answer: "granted",
  prompts: 0,
  token: "ExponentPushToken[test-phone]",
  reachable: false,
  canUnregister: true,
  tokenWait: null,
  autoRegister: false,
  channels: [],
  buttons: {},
  pushId: "push-1",
  dismissed: [],
  shown: [],
  confirmAt: null,
  arrive: null,
  arrivalsDone: 0,
  lastResponse: null,
});

// Kept outside the module registry, like the state, so the app's copy of
// the module and the test's share them.
const { received, responded } = (g.__pushListeners ??= {
  received: new Set(),
  responded: new Set(),
});
const tasks = (g.__tasks ??= {});
const handler = (g.__pushHandler ??= { current: null });

export function resetNotifications(): void {
  Object.assign(notifications, {
    status: "undetermined",
    canAskAgain: true,
    answer: "granted",
    prompts: 0,
    reachable: false,
    canUnregister: true,
    tokenWait: null,
    autoRegister: false,
    channels: [],
    buttons: {},
    pushId: "push-1",
    dismissed: [],
    shown: [],
    confirmAt: null,
    arrive: null,
    arrivalsDone: 0,
    lastResponse: null,
  });
}

const DEFAULT_ACTION = "expo.modules.notifications.actions.DEFAULT";

const asNotification = (data: Data): Notification => ({
  request: {
    identifier: notifications.pushId,
    content: { title: "₦5,000.00 at Shoprite", data },
  },
});

/** The user's answer to a push: a tap on it, or one of its buttons. */
export function response(data: Data, button = DEFAULT_ACTION): Response {
  return { actionIdentifier: button, notification: asNotification(data) };
}

/** A push arrives while the app is open. */
export function deliver(data: Data): void {
  for (const listener of received) listener(asNotification(data));
}

/** Whether a push that arrives while the app is open shows as a banner. */
export async function showsWhileOpen(data: Data): Promise<boolean> {
  const shown = await handler.current?.handleNotification(asNotification(data));
  return shown?.shouldShowBanner ?? false;
}

/** The user taps a push. */
export function tap(data: Data): void {
  for (const listener of responded) listener(response(data));
}

/** The user presses a button on a push while the app is open. */
export function press(button: string, data: Data): void {
  for (const listener of responded) listener(response(data, button));
}

/**
 * Android: the user presses a button while the app isn't on screen. The data
 * comes as text there, and only then.
 */
export async function pressInBackground(
  button: string,
  data: Data,
): Promise<void> {
  const pressed = response({}, button);
  pressed.notification.request.content.dataString = JSON.stringify(data);
  for (const task of Object.values(tasks)) await task({ data: pressed });
}

/** Android: a push arrives while the app isn't on screen, and there's a widget
 * on the home screen. */
export async function arriveInBackground(data: Data): Promise<void> {
  for (const task of Object.values(tasks)) await task({ data: { data } });
}

/** Expo's task manager, which runs the app's code with no screen. */
export function taskManagerMock() {
  return {
    defineTask: (name: string, task: Task) => {
      tasks[name] = task;
    },
  };
}

/** Our own iOS module, which answers Confirm. */
export function iosButtonsMock() {
  return {
    iosButtons: {
      confirmAt: (address: string) => {
        notifications.confirmAt = address;
      },
      addListener: (_event: string, listener: () => void) => {
        notifications.arrive = listener;
      },
      arrivalDone: () => {
        notifications.arrivalsDone += 1;
      },
    },
  };
}

export function notificationsMock() {
  const subscribe = <T>(set: Set<T>, listener: T) => {
    set.add(listener);
    return { remove: () => set.delete(listener) };
  };
  return {
    AndroidImportance: { HIGH: 5, DEFAULT: 4 },
    setNotificationHandler: (next: Handler) => {
      handler.current = next;
    },
    setNotificationChannelAsync: async (id: string) => {
      notifications.channels.push(id);
      return null;
    },
    getPermissionsAsync: async () => ({
      status: notifications.status,
      canAskAgain: notifications.canAskAgain,
      granted: notifications.status === "granted",
    }),
    requestPermissionsAsync: async () => {
      notifications.prompts += 1;
      notifications.status = notifications.answer;
      notifications.canAskAgain = notifications.answer !== "denied";
      return {
        status: notifications.status,
        canAskAgain: notifications.canAskAgain,
        granted: notifications.status === "granted",
      };
    },
    getExpoPushTokenAsync: async () => {
      await notifications.tokenWait;
      notifications.reachable = true;
      notifications.autoRegister = true;
      return { type: "expo", data: notifications.token };
    },
    setAutoServerRegistrationEnabledAsync: async (enabled: boolean) => {
      notifications.autoRegister = enabled;
    },
    unregisterForNotificationsAsync: async () => {
      if (!notifications.canUnregister) throw new Error("No connection");
      notifications.reachable = false;
    },
    addNotificationReceivedListener: (listener: (n: Notification) => void) =>
      subscribe(received, listener),
    addNotificationResponseReceivedListener: (
      listener: (r: Response) => void,
    ) => subscribe(responded, listener),
    // As on an iPhone: it adds to the sets it read, so one given meanwhile is
    // lost.
    setNotificationCategoryAsync: async (set: string, buttons: Button[]) => {
      const known = { ...notifications.buttons };
      await Promise.resolve();
      notifications.buttons = { ...known, [set]: buttons };
    },
    registerTaskAsync: async () => null,
    dismissNotificationAsync: async (id: string) => {
      notifications.dismissed.push(id);
    },
    dismissAllNotificationsAsync: async () => {
      notifications.dismissed.push("all");
    },
    scheduleNotificationAsync: async (notification: Shown) => {
      notifications.shown.push(notification);
      return notification.identifier;
    },
    getLastNotificationResponse: () => notifications.lastResponse,
    clearLastNotificationResponse: () => {
      notifications.lastResponse = null;
    },
  };
}
