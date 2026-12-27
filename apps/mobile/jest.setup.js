// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

// Reanimated 4.7's bundled mock still runs its native initialiser under Jest
// and throws, so tests use this minimal stand-in. Animations resolve to their
// end value immediately; CSS transition styles are inert. Extend it when
// src/ui or the onboarding stage uses more of the API. Layout animations
// (`entering`, `exiting`) are props the plain views ignore.
jest.mock("react-native-reanimated", () => {
  const { View, Text, ScrollView, Image } = require("react-native");
  const Animated = {
    View,
    Text,
    ScrollView,
    Image,
    FlatList: require("react-native").FlatList,
    createAnimatedComponent: (c) => c,
  };
  const toValue = (v) => v;
  // Layout animations: builders whose chained settings are ignored.
  const layoutAnimation = () => {
    const builder = new Proxy(
      {},
      { get: (_target, key) => (key === "build" ? () => ({}) : () => builder) },
    );
    return builder;
  };
  const sharedValue = (initial) => {
    const sv = { value: initial };
    sv.get = () => sv.value;
    sv.set = (next) => {
      sv.value = typeof next === "function" ? next(sv.value) : next;
    };
    return sv;
  };
  return {
    __esModule: true,
    default: Animated,
    ...Animated,
    useSharedValue: sharedValue,
    // Gesture Handler's hooks ask which config values are shared values.
    isSharedValue: (v) =>
      v !== null && typeof v === "object" && typeof v.get === "function",
    useAnimatedStyle: (factory) => factory(),
    useAnimatedProps: (factory) => factory(),
    useDerivedValue: (factory) => sharedValue(factory()),
    useReducedMotion: () => false,
    withSpring: toValue,
    withTiming: (value, _config, finished) => {
      finished?.(true);
      return value;
    },
    withDelay: (_delay, value) => value,
    withSequence: (...values) => values[values.length - 1],
    useAnimatedScrollHandler: () => () => {},
    interpolate: (value, input, output) => {
      const i = Math.max(
        0,
        Math.min(1, (value - input[0]) / (input[1] - input[0])),
      );
      return output[0] + i * (output[1] - output[0]);
    },
    interpolateColor: (_value, _input, output) => output[0],
    Extrapolation: { CLAMP: "clamp", EXTEND: "extend", IDENTITY: "identity" },
    Easing: { bezier: () => (t) => t, linear: (t) => t },
    cubicBezier: () => "ease-out",
    ReduceMotion: { System: "system", Always: "always", Never: "never" },
    FadeIn: layoutAnimation(),
    FadeInUp: layoutAnimation(),
    ZoomIn: layoutAnimation(),
    FadeOut: layoutAnimation(),
    FadeOutDown: layoutAnimation(),
    SlideInDown: layoutAnimation(),
    LinearTransition: layoutAnimation(),
    LayoutAnimationConfig: ({ children }) => children,
  };
});

// Node's fetch, which MSW intercepts, instead of expo/fetch (see jest.environment.js).
Object.assign(globalThis, globalThis.__nodeFetchGlobals);

// The API and the auth hub, as MSW serves them in tests (src/test/server.ts).
process.env.EXPO_PUBLIC_API_URL = "http://api.test";
process.env.EXPO_PUBLIC_CONSOLE_URL = "http://auth.test";
process.env.EXPO_PUBLIC_REVENUECAT_TEST_KEY = "test_key";

// The phone's keychain and MMKV files, kept outside the module registry so
// they outlive jest.resetModules() as they outlive the app on a phone.
// src/test/phone.ts restarts the app and wipes the phone. Each module load is
// one run of the app (`run`); writes from an earlier run are dropped, since an
// ended app can't write.
globalThis.__phone = { keychain: new Map(), files: new Map(), run: 0 };

jest.mock("expo-secure-store", () => {
  const phone = globalThis.__phone;
  const run = phone.run;
  const write = (change) => {
    if (run === phone.run) change(phone.keychain);
  };
  return {
    AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 1,
    getItem: (key) => phone.keychain.get(key) ?? null,
    setItem: (key, value) => write((items) => items.set(key, value)),
    getItemAsync: async (key) => phone.keychain.get(key) ?? null,
    setItemAsync: async (key, value) => write((items) => items.set(key, value)),
    deleteItemAsync: async (key) => write((items) => items.delete(key)),
  };
});

// MMKV's own Jest mock keeps each instance in memory only. Encryption isn't
// simulated.
jest.mock("react-native-mmkv", () => {
  const phone = globalThis.__phone;
  const run = phone.run;
  const alive = () => run === phone.run;
  const file = (id) => {
    if (!phone.files.has(id)) phone.files.set(id, new Map());
    return phone.files.get(id);
  };
  const read = (id, key, type) => {
    const value = phone.files.get(id)?.get(key);
    return typeof value === type ? value : undefined;
  };
  return {
    createMMKV: ({ id = "mmkv.default" } = {}) => ({
      id,
      set: (key, value) => void (alive() && file(id).set(key, value)),
      getString: (key) => read(id, key, "string"),
      getNumber: (key) => read(id, key, "number"),
      getBoolean: (key) => read(id, key, "boolean"),
      contains: (key) => phone.files.get(id)?.has(key) ?? false,
      remove: (key) => alive() && file(id).delete(key),
      getAllKeys: () => [...(phone.files.get(id)?.keys() ?? [])],
      clearAll: () => void (alive() && file(id).clear()),
      trim: () => {},
      get size() {
        return JSON.stringify([...(phone.files.get(id) ?? [])]).length;
      },
    }),
    existsMMKV: (id) => phone.files.has(id),
  };
});

jest.mock("expo-crypto", () => ({
  getRandomBytes: (count) =>
    new Uint8Array(require("node:crypto").randomBytes(count)),
  randomUUID: () => require("node:crypto").randomUUID(),
}));

jest.mock("expo-network", () => ({
  getNetworkStateAsync: async () => ({
    isConnected: true,
    isInternetReachable: true,
  }),
  addNetworkStateListener: () => ({ remove() {} }),
}));

// The onboarding stage and pages (src/features/onboarding).
// The package's own mock; its `exports` map hides the path, so load the file.
require(
  require("node:path").resolve(
    __dirname,
    "../../node_modules/@react-native-google-signin/google-signin/jest/build/jest/setup.js",
  ),
);
// Gesture Handler binds to its native module when imported (the intro's
// pager); its own setup swaps the module for a stand-in.
require("react-native-gesture-handler/jestSetup");

jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);
jest.mock("react-native-worklets", () =>
  require("react-native-worklets/lib/module/mock"),
);
jest.mock("expo-apple-authentication", () => ({
  isAvailableAsync: async () => false,
  signInAsync: async () => {
    throw new Error("Not available in tests");
  },
  AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 },
}));
jest.mock("expo-web-browser", () => ({
  openAuthSessionAsync: async () => ({ type: "cancel" }),
  maybeCompleteAuthSession: () => ({ type: "failed" }),
}));
jest.mock("expo-splash-screen", () => ({
  setOptions: () => {},
  preventAutoHideAsync: async () => true,
  hide: () => {},
  hideAsync: async () => {},
}));
// RevenueCat is a native module; tests drive a fake store (src/test/purchases.ts).
jest.mock("react-native-purchases", () =>
  require("./src/test/purchases").purchasesMock(),
);

// Push notifications: a fake phone (src/test/notifications.ts).
jest.mock("expo-notifications", () =>
  require("./src/test/notifications").notificationsMock(),
);
jest.mock("@/lib/notifications/iosButtons", () =>
  require("./src/test/notifications").iosButtonsMock(),
);
jest.mock("expo-task-manager", () =>
  require("./src/test/notifications").taskManagerMock(),
);

// Home-screen widgets are drawn by the phone.
jest.mock("expo-widgets", () => ({
  createWidget: () => ({ updateSnapshot() {}, updateTimeline() {} }),
}));

// The native bottom sheet (SwiftUI / Compose) can't run under Jest: the
// stand-in shows its React Native content while presented. The rest of
// @expo/ui is used as it is.
jest.mock("@expo/ui", () => {
  const actual = jest.requireActual("@expo/ui");
  const { createElement } = require("react");
  const { View } = require("react-native");
  return {
    ...actual,
    BottomSheet: ({ isPresented, children, testID }) =>
      isPresented ? createElement(View, { testID }, children) : null,
    RNHostView: ({ children }) => children,
  };
});

// The native menu can't open under Jest: the stand-in shows the trigger and
// every action as a pressable row, so tests can pick one.
jest.mock("@expo/ui/community/menu", () => {
  const { createElement, Fragment } = require("react");
  const { Pressable, Text, View } = require("react-native");
  const leaves = (actions) =>
    actions.flatMap((action) =>
      action.subactions ? leaves(action.subactions) : [action],
    );
  return {
    MenuView: ({ actions, onPressAction, children, testID }) =>
      createElement(
        View,
        { testID },
        children,
        createElement(
          Fragment,
          null,
          ...leaves(actions).map((action) =>
            createElement(
              Pressable,
              {
                key: action.id ?? action.title,
                accessibilityRole: "menuitem",
                accessibilityLabel: action.title,
                accessibilityState: { checked: action.state === "on" },
                onPress: () =>
                  onPressAction?.({
                    nativeEvent: { event: action.id ?? action.title },
                  }),
              },
              createElement(Text, null, action.title),
            ),
          ),
        ),
      ),
  };
});

// A web page can't load under Jest: the stand-in keeps what it was given.
jest.mock("react-native-webview", () => {
  const { createElement } = require("react");
  const { View } = require("react-native");
  return { WebView: (props) => createElement(View, props) };
});
