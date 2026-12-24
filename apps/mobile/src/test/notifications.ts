/**
 * A fake expo-notifications for tests, registered in jest.setup.js. The
 * phone's permission starts undecided; `notifications.answer` is what the
 * phone's prompt answers. `deliver` and `tap` play a push arriving and the
 * user tapping one.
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
  /** A push that started the app, read once. */
  lastResponse: { notification: Notification } | null;
};

type Notification = { request: { content: { data: Data } } };

const g = globalThis as unknown as {
  __notifications?: FakeNotifications;
  __pushListeners?: {
    received: Set<(n: Notification) => void>;
    responded: Set<(r: { notification: Notification }) => void>;
  };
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
  lastResponse: null,
});

// Kept outside the module registry, like the state, so the app's copy of
// the module and the test's share them.
const { received, responded } = (g.__pushListeners ??= {
  received: new Set(),
  responded: new Set(),
});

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
    lastResponse: null,
  });
}

const asNotification = (data: Data): Notification => ({
  request: { content: { data } },
});

/** A push arrives while the app is open. */
export function deliver(data: Data): void {
  for (const listener of received) listener(asNotification(data));
}

/** The user taps a push. */
export function tap(data: Data): void {
  for (const listener of responded) {
    listener({ notification: asNotification(data) });
  }
}

export function notificationsMock() {
  const subscribe = <T>(set: Set<T>, listener: T) => {
    set.add(listener);
    return { remove: () => set.delete(listener) };
  };
  return {
    AndroidImportance: { HIGH: 5, DEFAULT: 4 },
    setNotificationHandler: () => {},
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
      listener: (r: { notification: Notification }) => void,
    ) => subscribe(responded, listener),
    getLastNotificationResponse: () => notifications.lastResponse,
    clearLastNotificationResponse: () => {
      notifications.lastResponse = null;
    },
  };
}
